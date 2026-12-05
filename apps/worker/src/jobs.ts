import type { PgBoss } from "pg-boss";
import {
  AI_ENGINES,
  calculateOpportunityScore,
  classifyCitationSource,
  FIRECRAWL_SCRAPE_COST_MICROCENTS,
  generateComparisonPage,
  getAdaptersForEngine,
  getGitHubInstallationToken,
  getPlanLimits,
  githubRepoSchema,
  isCloudMode,
  isSafeHttpUrl,
  isSafeRepoFilePath,
  openPullRequestForFile,
  runTechnicalAeoAudit,
  sanitizeUpstreamError,
  WORKFLOW_QUEUES,
  type AiEngine,
  type PlanTier,
  type ProbeCitation,
  type ProviderKey,
  type VisibilityProbeAdapter,
} from "@parrotrank/core";
import {
  actionQueue,
  and,
  asc,
  assertCloudEntitlement,
  assertSpendWithinCap,
  botEvents,
  brandMemory,
  citationSources,
  desc,
  eq,
  getDb,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  oauthToken,
  or,
  projects,
  publicScans,
  recordAiSpendEvent,
  technicalAudits,
  trackedPrompts,
  verification,
  visibilityChecks,
  workspaceBilling,
  type CloudEntitlementResult,
  type ParrotRankDb,
  type RecordAiSpendEventInput,
  type SpendCapResult,
} from "@parrotrank/db";
import { markWorkflowRun, runDurableStep } from "./durable.js";
import {
  resolveProviderKeyWithMeta,
  type ResolveProviderKeyOptions,
  type ResolvedProviderKeyResult,
} from "./secrets.js";

export const MAINTENANCE_PRUNE_QUEUE = "maintenance.prune";
export const MAX_BRAND_MEMORY_ROWS = 30;
export const MAX_BRAND_MEMORY_CHARS = 2000;
export const MAX_BRAND_MEMORY_KEY_CHARS = 120;
export const MAX_ENGINES_PER_PROMPT = AI_ENGINES.length; // 4
export const MAX_CRON_AUDIT_PROJECTS = 250;

const VALID_ENGINE_SET = new Set<string>(AI_ENGINES);

/**
 * Structured non-retriable worker policy/security error.
 * Caught by pg-boss wrappers so rejected jobs do not spin retries.
 */
export class WorkerPolicyError extends Error {
  readonly code: string;
  readonly nonRetriable = true;

  constructor(code: string, message: string) {
    super(message);
    this.name = "WorkerPolicyError";
    this.code = code;
  }
}

export interface SweepJobPayload {
  workflowRunId?: string;
  projectId?: string;
  trigger?: "cron" | "manual";
}

export interface ProbeJobPayload {
  workflowRunId?: string;
  projectId: string;
  promptId: string;
  engine: AiEngine;
}

export interface CitationsAnalyzePayload {
  workflowRunId?: string;
  visibilityCheckId: string;
  projectId: string;
  citations: ProbeCitation[];
  brandCited: boolean;
  competitorsMentioned: string[];
}

export interface AuditTechnicalPayload {
  workflowRunId?: string;
  projectId?: string;
  trigger?: "cron" | "manual";
}

export interface ComparisonJobPayload {
  workflowRunId?: string;
  projectId: string;
  competitorName: string;
  competitorDomain?: string;
  pageType: "comparison" | "alternative";
  targetPath?: string;
}

export interface ExecutePrJobPayload {
  workflowRunId?: string;
  actionId: string;
  projectId: string;
}

export interface SweepPromptRecord {
  id: string;
  engines: string[];
  cadence: string;
}

export interface SelectedSweepPrompt {
  id: string;
  engines: AiEngine[];
}

export interface ActionApprovalRecord {
  id: string;
  projectId: string;
  status: string;
  approvedBy: string | null | undefined;
  payload: Record<string, unknown>;
  workflowRunId?: string | null;
  title: string;
  summary: string;
}

export interface ProjectGitHubRecord {
  id: string;
  workspaceId: string;
  githubRepo: string | null;
  githubInstallationId: string | null;
  githubDefaultBranch: string | null;
}

function extractHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "unknown";
  }
}

/**
 * Deduplicates and validates prompt engines defensively, capping to max 4 unique valid AI engines.
 * Protects pg-boss fan-out against legacy or malformed rows containing repeated engines.
 */
export function sanitizePromptEngines(rawEngines: readonly string[]): AiEngine[] {
  const seen = new Set<AiEngine>();
  for (const engine of rawEngines) {
    if (VALID_ENGINE_SET.has(engine)) {
      seen.add(engine as AiEngine);
      if (seen.size >= MAX_ENGINES_PER_PROMPT) break;
    }
  }
  return Array.from(seen);
}

/**
 * Determines whether an active prompt should run in a sweep:
 * - Manual sweeps always run active prompts.
 * - Daily scheduled cron sweeps run "weekly" prompts only on Sundays UTC (getUTCDay() === 0).
 */
export function shouldRunPromptInSweep(
  prompt: { cadence?: string | null },
  options: { isScheduledCron: boolean; now?: Date }
): boolean {
  if (!options.isScheduledCron) {
    return true;
  }
  if (prompt.cadence === "weekly") {
    const now = options.now ?? new Date();
    return now.getUTCDay() === 0;
  }
  return true;
}

/**
 * Filters active prompts by cadence, enforces workspace `maxDailyPrompts` budget,
 * and deduplicates engines (max 4) defensively.
 */
export function selectPromptsForSweep(
  prompts: readonly SweepPromptRecord[],
  options: {
    isScheduledCron: boolean;
    maxPrompts: number;
    now?: Date;
  }
): SelectedSweepPrompt[] {
  const limit = Math.max(0, Math.floor(options.maxPrompts));
  if (limit === 0) return [];

  const selected: SelectedSweepPrompt[] = [];
  for (const prompt of prompts) {
    if (selected.length >= limit) break;
    if (!shouldRunPromptInSweep(prompt, options)) continue;

    const engines = sanitizePromptEngines(prompt.engines);
    if (engines.length === 0) continue;

    selected.push({ id: prompt.id, engines });
  }
  return selected;
}

/**
 * Defensively caps brand memory entries loaded for LLM comparison page generation
 * (max 30 rows, max 2000 chars per item content) to prevent prompt-stuffing token cost attacks.
 */
export function capBrandMemories<
  T extends { category: string; key: string; content: string },
>(
  memories: readonly T[]
): Array<{ category: string; key: string; content: string }> {
  return memories.slice(0, MAX_BRAND_MEMORY_ROWS).map((m) => ({
    category: m.category,
    key: m.key.slice(0, MAX_BRAND_MEMORY_KEY_CHARS),
    content: m.content.slice(0, MAX_BRAND_MEMORY_CHARS),
  }));
}

export function extractContentFromActionPayload(
  payload: Record<string, unknown>
): { filePath: string; fileContent: string } | null {
  const filePath =
    typeof payload.filePath === "string" && payload.filePath.trim().length > 0
      ? payload.filePath.trim()
      : typeof payload.targetPath === "string" &&
          payload.targetPath.trim().length > 0
        ? payload.targetPath.trim()
        : "";
  if (!filePath) return null;

  if (
    typeof payload.markdownContent === "string" &&
    payload.markdownContent.length > 0
  ) {
    return { filePath, fileContent: payload.markdownContent };
  }

  if (typeof payload.unifiedDiff === "string") {
    const addedLines = payload.unifiedDiff
      .split("\n")
      .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
      .map((line) => line.slice(1));
    if (addedLines.length > 0) {
      return { filePath, fileContent: `${addedLines.join("\n")}\n` };
    }
  }

  return null;
}

/**
 * Strict Human-in-the-Loop re-verification executed right before opening any PR.
 */
export function assertActionApprovedForExecution(
  action: Pick<ActionApprovalRecord, "id" | "projectId" | "status" | "approvedBy">,
  project: { id: string }
): void {
  if (action.projectId !== project.id) {
    throw new WorkerPolicyError(
      "HITL_PROJECT_MISMATCH",
      "HITL verification failed: action does not belong to target project."
    );
  }
  if (action.status !== "approved") {
    throw new WorkerPolicyError(
      "HITL_NOT_APPROVED",
      `HITL verification failed: action status is '${action.status}', expected 'approved'.`
    );
  }
  if (
    typeof action.approvedBy !== "string" ||
    action.approvedBy.trim().length === 0
  ) {
    throw new WorkerPolicyError(
      "HITL_MISSING_APPROVER",
      "HITL verification failed: action is missing approvedBy human approver ID."
    );
  }
}

/**
 * Validates all repo file paths carried by an action payload using `isSafeRepoFilePath`.
 */
export function assertSafeActionPaths(payload: Record<string, unknown>): void {
  if (
    typeof payload.targetPath === "string" &&
    payload.targetPath.trim().length > 0 &&
    !isSafeRepoFilePath(payload.targetPath.trim())
  ) {
    throw new WorkerPolicyError(
      "INVALID_TARGET_PATH",
      "Refusing action execution: targetPath must be a safe repo-relative content file."
    );
  }

  if (
    typeof payload.filePath === "string" &&
    payload.filePath.trim().length > 0 &&
    !isSafeRepoFilePath(payload.filePath.trim())
  ) {
    throw new WorkerPolicyError(
      "INVALID_FILE_PATH",
      "Refusing action execution: filePath must be a safe repo-relative content file."
    );
  }
}

export interface ResolveGitHubTokenDeps {
  isCloudMode: () => boolean;
  env: Record<string, string | undefined>;
  getGitHubInstallationToken: typeof getGitHubInstallationToken;
}

/**
 * Resolves a GitHub token for opening an approved Pull Request:
 * - In Cloud mode: NEVER falls back to global `process.env.GITHUB_TOKEN`.
 *   Requires a workspace-owned GitHub App installation (`project.githubInstallationId`)
 *   and scopes the installation token strictly to `project.githubRepo`.
 * - In Self-Hosted mode: prefers GitHub App installation (also single-repo scoped),
 *   falling back to `process.env.GITHUB_TOKEN` when configured.
 */
export async function resolveGitHubTokenForProject(
  project: Pick<ProjectGitHubRecord, "githubInstallationId" | "githubRepo">,
  depsOverrides?: Partial<ResolveGitHubTokenDeps>
): Promise<string | null> {
  const deps: ResolveGitHubTokenDeps = {
    isCloudMode: () => isCloudMode(),
    env: process.env,
    getGitHubInstallationToken,
    ...(depsOverrides ?? {}),
  };

  const repoParse = project.githubRepo
    ? githubRepoSchema.safeParse(project.githubRepo)
    : null;
  const validRepo = repoParse?.success ? repoParse.data : null;

  const appId = deps.env.GITHUB_APP_ID?.trim();
  const privateKey = deps.env.GITHUB_APP_PRIVATE_KEY?.trim();

  if (appId && privateKey && project.githubInstallationId && validRepo) {
    return deps.getGitHubInstallationToken({
      appId,
      privateKeyPem: privateKey,
      installationId: project.githubInstallationId,
      repositoryName: validRepo,
    });
  }

  // P1-1: Never fall back to a global PAT in multi-tenant Cloud mode.
  if (!deps.isCloudMode()) {
    const fallbackPat = deps.env.GITHUB_TOKEN?.trim();
    if (fallbackPat) {
      return fallbackPat;
    }
  }

  return null;
}

// ============================================================================
// Injectable Job Executors (used by registerWorkers and directly unit-tested)
// ============================================================================

export interface SweepJobDeps {
  sendProbe: (payload: ProbeJobPayload) => Promise<void>;
  isCloudMode: () => boolean;
  now: () => Date;
  loadProjects: (
    projectId?: string
  ) => Promise<Array<{ id: string; workspaceId: string }>>;
  loadActivePrompts: (projectId: string) => Promise<SweepPromptRecord[]>;
  assertCloudEntitlement: (
    workspaceId: string,
    feature: "ai_probe"
  ) => Promise<CloudEntitlementResult>;
  assertSpendWithinCap: (
    workspaceId: string,
    planTier: PlanTier
  ) => Promise<SpendCapResult>;
  runDurableStep: typeof runDurableStep;
  markWorkflowRun: typeof markWorkflowRun;
}

export async function executeVisibilitySweepJob(
  payload: SweepJobPayload,
  depsOverrides: Partial<SweepJobDeps> & Pick<SweepJobDeps, "sendProbe">
): Promise<{ probesEnqueued: number; skippedWorkspaces: number }> {
  const deps: SweepJobDeps = {
    isCloudMode: () => isCloudMode(),
    now: () => new Date(),
    loadProjects: async (projectId) => {
      const db = getDb();
      if (projectId) {
        return db
          .select({ id: projects.id, workspaceId: projects.workspaceId })
          .from(projects)
          .where(eq(projects.id, projectId));
      }
      if (isCloudMode()) {
        return db
          .select({ id: projects.id, workspaceId: projects.workspaceId })
          .from(projects)
          .innerJoin(
            workspaceBilling,
            eq(projects.workspaceId, workspaceBilling.workspaceId)
          )
          .where(
            and(
              inArray(workspaceBilling.status, ["active", "trialing"]),
              ne(workspaceBilling.planTier, "free")
            )
          )
          .orderBy(asc(projects.createdAt));
      }
      return db
        .select({ id: projects.id, workspaceId: projects.workspaceId })
        .from(projects)
        .orderBy(asc(projects.createdAt));
    },
    loadActivePrompts: async (projectId) => {
      const db = getDb();
      return db
        .select({
          id: trackedPrompts.id,
          engines: trackedPrompts.engines,
          cadence: trackedPrompts.cadence,
        })
        .from(trackedPrompts)
        .where(
          and(
            eq(trackedPrompts.projectId, projectId),
            eq(trackedPrompts.isActive, true)
          )
        )
        .orderBy(asc(trackedPrompts.createdAt));
    },
    assertCloudEntitlement: (workspaceId, feature) =>
      assertCloudEntitlement(workspaceId, feature),
    assertSpendWithinCap: (workspaceId, planTier) =>
      assertSpendWithinCap(workspaceId, planTier),
    runDurableStep,
    markWorkflowRun,
    ...depsOverrides,
  };

  const { workflowRunId, projectId } = payload;
  const isScheduledCron =
    payload.trigger === "cron" || (!projectId && payload.trigger !== "manual");
  const now = deps.now();

  await deps.markWorkflowRun(workflowRunId, "running");

  try {
    const result = await deps.runDurableStep(
      workflowRunId,
      "fan_out_prompts",
      async () => {
        const targetProjects = await deps.loadProjects(projectId);
        const cloud = deps.isCloudMode();

        const entitlementCache = new Map<string, CloudEntitlementResult>();
        const spendCapCache = new Map<string, SpendCapResult>();
        const workspacePromptCount = new Map<string, number>();
        const skippedWorkspaces = new Set<string>();

        let probeCount = 0;

        for (const proj of targetProjects) {
          let planTier: PlanTier = "self_hosted";

          if (cloud) {
            let entitlement = entitlementCache.get(proj.workspaceId);
            if (!entitlement) {
              entitlement = await deps.assertCloudEntitlement(
                proj.workspaceId,
                "ai_probe"
              );
              entitlementCache.set(proj.workspaceId, entitlement);
            }

            if (!entitlement.allowed) {
              skippedWorkspaces.add(proj.workspaceId);
              if (!isScheduledCron && projectId) {
                throw new WorkerPolicyError(
                  entitlement.code,
                  entitlement.reason ??
                    "Workspace subscription is not eligible for live AI visibility sweeps."
                );
              }
              continue;
            }

            planTier = entitlement.planTier;

            let spendCap = spendCapCache.get(proj.workspaceId);
            if (!spendCap) {
              spendCap = await deps.assertSpendWithinCap(
                proj.workspaceId,
                planTier
              );
              spendCapCache.set(proj.workspaceId, spendCap);
            }

            if (!spendCap.allowed) {
              skippedWorkspaces.add(proj.workspaceId);
              if (!isScheduledCron && projectId) {
                throw new WorkerPolicyError(
                  spendCap.code,
                  spendCap.reason ??
                    "Daily AI spend safety cap reached."
                );
              }
              continue;
            }
          }

          const maxDailyPrompts = getPlanLimits(planTier).maxDailyPrompts;
          const usedForWorkspace =
            workspacePromptCount.get(proj.workspaceId) ?? 0;
          const remainingBudget = Math.max(
            0,
            maxDailyPrompts - usedForWorkspace
          );
          if (remainingBudget <= 0) continue;

          const prompts = await deps.loadActivePrompts(proj.id);
          const selectedPrompts = selectPromptsForSweep(prompts, {
            isScheduledCron,
            maxPrompts: remainingBudget,
            now,
          });

          workspacePromptCount.set(
            proj.workspaceId,
            usedForWorkspace + selectedPrompts.length
          );

          for (const prompt of selectedPrompts) {
            for (const engine of prompt.engines) {
              await deps.sendProbe({
                workflowRunId,
                projectId: proj.id,
                promptId: prompt.id,
                engine,
              });
              probeCount += 1;
            }
          }
        }

        return {
          probesEnqueued: probeCount,
          skippedWorkspaces: skippedWorkspaces.size,
        };
      }
    );

    await deps.markWorkflowRun(workflowRunId, "completed", {
      outputPayload: result,
    });
    return result;
  } catch (err) {
    const safeError = sanitizeUpstreamError(
      err,
      "Visibility sweep failed."
    );
    await deps.markWorkflowRun(workflowRunId, "failed", {
      errorMessage: safeError,
    });
    throw err;
  }
}

export interface ProbeProjectRecord {
  id: string;
  workspaceId: string;
  brandName: string;
  domain: string;
  brandAliases: string[];
  competitors: Array<{ name: string; domain: string }>;
}

export interface ProbeJobDeps {
  isCloudMode: () => boolean;
  loadProjectAndPrompt: (
    projectId: string,
    promptId: string
  ) => Promise<{
    project: ProbeProjectRecord | null;
    prompt: { id: string; promptText: string } | null;
  }>;
  assertCloudEntitlement: (
    workspaceId: string,
    feature: "ai_probe"
  ) => Promise<CloudEntitlementResult>;
  assertSpendWithinCap: (
    workspaceId: string,
    planTier: PlanTier
  ) => Promise<SpendCapResult>;
  getAdaptersForEngine: (engine: AiEngine) => VisibilityProbeAdapter[];
  resolveProviderKeyWithMeta: (
    workspaceId: string,
    provider: ProviderKey,
    options?: ResolveProviderKeyOptions
  ) => Promise<ResolvedProviderKeyResult>;
  runDurableStep: typeof runDurableStep;
  recordAiSpendEvent: (input: RecordAiSpendEventInput) => Promise<void>;
  saveVisibilityCheck: (values: {
    promptId: string;
    projectId: string;
    engine: string;
    modelUsed: string;
    rawAnswer: string;
    brandMentioned: boolean;
    brandCited: boolean;
    mentionRank: number | null;
    sentiment: string;
    competitorsMentioned: string[];
    latencyMs: number;
    costMicrocents: number;
  }) => Promise<{ id: string } | null>;
  sendCitationsAnalyze: (payload: CitationsAnalyzePayload) => Promise<void>;
}

export async function executeVisibilityProbeJob(
  payload: ProbeJobPayload,
  depsOverrides: Partial<ProbeJobDeps> & Pick<ProbeJobDeps, "sendCitationsAnalyze">
): Promise<{ executed: boolean; skippedReason?: string }> {
  const deps: ProbeJobDeps = {
    isCloudMode: () => isCloudMode(),
    loadProjectAndPrompt: async (projectId, promptId) => {
      const db = getDb();
      const [[project], [prompt]] = await Promise.all([
        db.select().from(projects).where(eq(projects.id, projectId)).limit(1),
        db
          .select({
            id: trackedPrompts.id,
            promptText: trackedPrompts.promptText,
          })
          .from(trackedPrompts)
          .where(eq(trackedPrompts.id, promptId))
          .limit(1),
      ]);
      return { project: project ?? null, prompt: prompt ?? null };
    },
    assertCloudEntitlement: (workspaceId, feature) =>
      assertCloudEntitlement(workspaceId, feature),
    assertSpendWithinCap: (workspaceId, planTier) =>
      assertSpendWithinCap(workspaceId, planTier),
    getAdaptersForEngine,
    resolveProviderKeyWithMeta,
    runDurableStep,
    recordAiSpendEvent: (input) => recordAiSpendEvent(input),
    saveVisibilityCheck: async (values) => {
      const db = getDb();
      const [saved] = await db
        .insert(visibilityChecks)
        .values(values)
        .returning({ id: visibilityChecks.id });
      return saved ?? null;
    },
    ...depsOverrides,
  };

  const { workflowRunId, projectId, promptId, engine } = payload;
  if (!VALID_ENGINE_SET.has(engine)) {
    return { executed: false, skippedReason: "INVALID_ENGINE" };
  }

  const { project, prompt } = await deps.loadProjectAndPrompt(
    projectId,
    promptId
  );
  if (!project || !prompt) {
    return { executed: false, skippedReason: "NOT_FOUND" };
  }

  const cloud = deps.isCloudMode();
  let entitlement: CloudEntitlementResult | undefined;
  let spendCap: SpendCapResult | undefined;

  if (cloud) {
    entitlement = await deps.assertCloudEntitlement(
      project.workspaceId,
      "ai_probe"
    );
    if (!entitlement.allowed) {
      console.warn(
        `[parrotrank/worker] Blocked visibility.probe (entitlement): workspace=${project.workspaceId} project=${project.id} code=${entitlement.code}`
      );
      return { executed: false, skippedReason: entitlement.code };
    }

    spendCap = await deps.assertSpendWithinCap(
      project.workspaceId,
      entitlement.planTier
    );
  }

  const candidates = deps.getAdaptersForEngine(engine);
  let selectedAdapter: VisibilityProbeAdapter | null = null;
  let selectedApiKey: string | null = null;
  let selectedSource: ResolvedProviderKeyResult["source"] = "missing";
  let lastDeniedCode: string | undefined;

  for (const candidate of candidates) {
    const resolved = await deps.resolveProviderKeyWithMeta(
      project.workspaceId,
      candidate.requiredProvider,
      {
        feature: "ai_probe",
        entitlement,
        spendCap,
      }
    );
    if (resolved.apiKey) {
      selectedAdapter = candidate;
      selectedApiKey = resolved.apiKey;
      selectedSource = resolved.source;
      break;
    }
    if (resolved.source === "denied" && resolved.deniedCode) {
      lastDeniedCode = resolved.deniedCode;
    }
  }

  if (!selectedAdapter || !selectedApiKey) {
    if (lastDeniedCode) {
      console.warn(
        `[parrotrank/worker] Blocked visibility.probe (${lastDeniedCode}): engine=${engine} workspace=${project.workspaceId}`
      );
      return { executed: false, skippedReason: lastDeniedCode };
    }
    console.log(
      `[parrotrank/worker] Graceful BYOK skip: no API key configured for engine=${engine} workspace=${project.workspaceId}`
    );
    return { executed: false, skippedReason: "NO_API_KEY" };
  }

  const adapter = selectedAdapter;
  const apiKey = selectedApiKey;

  const result = await deps.runDurableStep(
    workflowRunId,
    `probe_${engine}`,
    async () =>
      adapter.probe({
        prompt: prompt.promptText,
        brandName: project.brandName,
        brandDomain: project.domain,
        brandAliases: project.brandAliases,
        competitors: project.competitors,
        apiKey,
      })
  );

  // Immediately record real platform AI spend so 24h circuit breakers update in real time.
  if (cloud && selectedSource === "platform") {
    await deps.recordAiSpendEvent({
      workspaceId: project.workspaceId,
      projectId: project.id,
      provider: adapter.requiredProvider,
      operation: "visibility_probe",
      costMicrocents: result.costMicrocents,
    });
  }

  const savedCheck = await deps.saveVisibilityCheck({
    promptId: prompt.id,
    projectId: project.id,
    engine: result.engine,
    modelUsed: result.modelUsed,
    rawAnswer: result.rawAnswer,
    brandMentioned: result.brandMentioned,
    brandCited: result.brandCited,
    mentionRank: result.mentionRank,
    sentiment: result.sentiment,
    competitorsMentioned: result.competitorsMentioned,
    latencyMs: result.latencyMs,
    costMicrocents: result.costMicrocents,
  });

  if (savedCheck && result.citations.length > 0) {
    await deps.sendCitationsAnalyze({
      workflowRunId,
      visibilityCheckId: savedCheck.id,
      projectId: project.id,
      citations: result.citations,
      brandCited: result.brandCited,
      competitorsMentioned: result.competitorsMentioned,
    });
  }

  return { executed: true };
}

export interface ComparisonJobDeps {
  isCloudMode: () => boolean;
  loadProject: (
    projectId: string
  ) => Promise<{
    id: string;
    workspaceId: string;
    brandName: string;
    domain: string;
  } | null>;
  assertCloudEntitlement: (
    workspaceId: string,
    feature: "content_generation"
  ) => Promise<CloudEntitlementResult>;
  assertSpendWithinCap: (
    workspaceId: string,
    planTier: PlanTier
  ) => Promise<SpendCapResult>;
  loadBrandMemories: (
    projectId: string
  ) => Promise<Array<{ category: string; key: string; content: string }>>;
  loadTopCitations: (
    projectId: string
  ) => Promise<
    Array<{ url: string; sourceType: string; pageTitle: string | null }>
  >;
  resolveProviderKeyWithMeta: (
    workspaceId: string,
    provider: ProviderKey,
    options?: ResolveProviderKeyOptions
  ) => Promise<ResolvedProviderKeyResult>;
  generateComparisonPage: typeof generateComparisonPage;
  recordAiSpendEvent: (input: RecordAiSpendEventInput) => Promise<void>;
  enqueueActionItem: (values: {
    projectId: string;
    workflowRunId: string | null;
    actionType: string;
    title: string;
    summary: string;
    payload: Record<string, unknown>;
    status: string;
  }) => Promise<{ id: string } | null>;
  runDurableStep: typeof runDurableStep;
  markWorkflowRun: typeof markWorkflowRun;
}

export async function executeComparisonJob(
  payload: ComparisonJobPayload,
  depsOverrides?: Partial<ComparisonJobDeps>
): Promise<{ actionId?: string; costMicrocents: number }> {
  const deps: ComparisonJobDeps = {
    isCloudMode: () => isCloudMode(),
    loadProject: async (projectId) => {
      const db = getDb();
      const [project] = await db
        .select({
          id: projects.id,
          workspaceId: projects.workspaceId,
          brandName: projects.brandName,
          domain: projects.domain,
        })
        .from(projects)
        .where(eq(projects.id, projectId))
        .limit(1);
      return project ?? null;
    },
    assertCloudEntitlement: (workspaceId, feature) =>
      assertCloudEntitlement(workspaceId, feature),
    assertSpendWithinCap: (workspaceId, planTier) =>
      assertSpendWithinCap(workspaceId, planTier),
    loadBrandMemories: async (projectId) => {
      const db = getDb();
      return db
        .select({
          category: brandMemory.category,
          key: brandMemory.key,
          content: brandMemory.content,
        })
        .from(brandMemory)
        .where(eq(brandMemory.projectId, projectId))
        .orderBy(desc(brandMemory.updatedAt))
        .limit(MAX_BRAND_MEMORY_ROWS);
    },
    loadTopCitations: async (projectId) => {
      const db = getDb();
      return db
        .select({
          url: citationSources.url,
          sourceType: citationSources.sourceType,
          pageTitle: citationSources.pageTitle,
        })
        .from(citationSources)
        .where(eq(citationSources.projectId, projectId))
        .orderBy(desc(citationSources.opportunityScore))
        .limit(6);
    },
    resolveProviderKeyWithMeta,
    generateComparisonPage,
    recordAiSpendEvent: (input) => recordAiSpendEvent(input),
    enqueueActionItem: async (values) => {
      const db = getDb();
      const [queued] = await db
        .insert(actionQueue)
        .values(values)
        .returning({ id: actionQueue.id });
      return queued ?? null;
    },
    runDurableStep,
    markWorkflowRun,
    ...(depsOverrides ?? {}),
  };

  const {
    workflowRunId,
    projectId,
    competitorName,
    competitorDomain,
    pageType,
    targetPath,
  } = payload;

  await deps.markWorkflowRun(workflowRunId, "running");

  try {
    if (
      targetPath !== undefined &&
      targetPath.trim().length > 0 &&
      !isSafeRepoFilePath(targetPath.trim())
    ) {
      throw new WorkerPolicyError(
        "INVALID_TARGET_PATH",
        "Invalid targetPath: must be a safe repo-relative content file (.md, .mdx, .txt, .json, .jsonld)."
      );
    }

    const project = await deps.loadProject(projectId);
    if (!project) {
      throw new WorkerPolicyError("PROJECT_NOT_FOUND", "Project not found.");
    }

    const cloud = deps.isCloudMode();
    let entitlement: CloudEntitlementResult | undefined;
    let spendCap: SpendCapResult | undefined;

    if (cloud) {
      entitlement = await deps.assertCloudEntitlement(
        project.workspaceId,
        "content_generation"
      );
      if (!entitlement.allowed) {
        throw new WorkerPolicyError(
          entitlement.code,
          entitlement.reason ??
            "Workspace is not entitled to generate comparison pages."
        );
      }

      spendCap = await deps.assertSpendWithinCap(
        project.workspaceId,
        entitlement.planTier
      );
    }

    const [rawMemories, topCitations, anthropicResolved, openaiResolved] =
      await Promise.all([
        deps.loadBrandMemories(projectId),
        deps.loadTopCitations(projectId),
        deps.resolveProviderKeyWithMeta(project.workspaceId, "anthropic", {
          feature: "content_generation",
          entitlement,
          spendCap,
        }),
        deps.resolveProviderKeyWithMeta(project.workspaceId, "openai", {
          feature: "content_generation",
          entitlement,
          spendCap,
        }),
      ]);

    const llmCandidates = [
      anthropicResolved.apiKey
        ? {
            provider: "anthropic" as const,
            apiKey: anthropicResolved.apiKey,
            source: anthropicResolved.source,
          }
        : null,
      openaiResolved.apiKey
        ? {
            provider: "openai" as const,
            apiKey: openaiResolved.apiKey,
            source: openaiResolved.source,
          }
        : null,
    ].filter((c): c is NonNullable<typeof c> => c !== null);

    const selectedLlm = llmCandidates[0] ?? null;
    const fallbackLlm = llmCandidates[1] ?? null;

    if (cloud && !selectedLlm && spendCap && !spendCap.allowed) {
      throw new WorkerPolicyError(
        spendCap.code,
        spendCap.reason ??
          "Daily AI spend safety cap reached. Content generation paused until reset."
      );
    }

    // Defensively cap loaded brand memories (max 30 rows, 2000 chars each)
    const memories = capBrandMemories(rawMemories);

    const generated = await deps.runDurableStep(
      workflowRunId,
      "generate_comparison_mdx",
      () =>
        deps.generateComparisonPage({
          brandName: project.brandName,
          brandDomain: project.domain,
          competitorName,
          competitorDomain,
          pageType,
          targetPath,
          memories,
          topCitations: topCitations.map((c) => ({
            url: c.url,
            sourceType: c.sourceType,
            pageTitle: c.pageTitle,
          })),
          llmProvider: selectedLlm
            ? { provider: selectedLlm.provider, apiKey: selectedLlm.apiKey }
            : null,
          fallbackLlmProvider: fallbackLlm
            ? { provider: fallbackLlm.provider, apiKey: fallbackLlm.apiKey }
            : null,
        })
    );

    const actualLlm =
      (generated.providerUsed
        ? llmCandidates.find((c) => c.provider === generated.providerUsed)
        : selectedLlm) ?? selectedLlm;

    if (
      cloud &&
      actualLlm &&
      actualLlm.source === "platform" &&
      generated.generationMode === "llm"
    ) {
      await deps.recordAiSpendEvent({
        workspaceId: project.workspaceId,
        projectId: project.id,
        provider: actualLlm.provider,
        operation: "content_comparison",
        costMicrocents: generated.costMicrocents,
      });
    }

    const queuedAction = await deps.enqueueActionItem({
      projectId: project.id,
      workflowRunId: workflowRunId ?? null,
      actionType: "create_comparison_page",
      title: generated.title,
      summary: `AEO ${pageType} page targeting ${competitorName} (${generated.filePath}) generated via ${generated.modelUsed}.`,
      payload: {
        filePath: generated.filePath,
        slug: generated.slug,
        competitorName,
        pageType,
        generationMode: generated.generationMode,
        modelUsed: generated.modelUsed,
        markdownContent: generated.markdownContent,
        unifiedDiff: generated.unifiedDiff,
      },
      status: "pending_approval",
    });

    await deps.markWorkflowRun(workflowRunId, "waiting_approval", {
      outputPayload: {
        actionId: queuedAction?.id,
        filePath: generated.filePath,
        generationMode: generated.generationMode,
        modelUsed: generated.modelUsed,
      },
    });

    return {
      actionId: queuedAction?.id,
      costMicrocents: generated.costMicrocents,
    };
  } catch (err) {
    const safeMessage = sanitizeUpstreamError(
      err,
      "Comparison page generation failed."
    );
    await deps.markWorkflowRun(workflowRunId, "failed", {
      errorMessage: safeMessage,
    });
    throw err;
  }
}

export interface ExecutePrJobDeps {
  isCloudMode: () => boolean;
  loadActionAndProject: (
    actionId: string,
    projectId: string
  ) => Promise<{
    action: ActionApprovalRecord | null;
    project: ProjectGitHubRecord | null;
  }>;
  claimApprovedAction: (actionId: string, projectId: string) => Promise<boolean>;
  markActionFailed: (
    actionId: string,
    projectId: string,
    payload: Record<string, unknown>,
    safeMessage: string
  ) => Promise<void>;
  markActionCompleted: (
    actionId: string,
    projectId: string,
    values: {
      githubPrUrl?: string;
      payload: Record<string, unknown>;
    }
  ) => Promise<void>;
  resolveGitHubTokenForProject: (
    project: Pick<ProjectGitHubRecord, "githubInstallationId" | "githubRepo">
  ) => Promise<string | null>;
  openPullRequestForFile: typeof openPullRequestForFile;
  runDurableStep: typeof runDurableStep;
  markWorkflowRun: typeof markWorkflowRun;
}

export async function executePrActionJob(
  payload: ExecutePrJobPayload,
  depsOverrides?: Partial<ExecutePrJobDeps>
): Promise<{ githubPrUrl?: string; exportReady?: boolean }> {
  const deps: ExecutePrJobDeps = {
    isCloudMode: () => isCloudMode(),
    loadActionAndProject: async (actionId, projectId) => {
      const db = getDb();
      const [[action], [project]] = await Promise.all([
        db
          .select()
          .from(actionQueue)
          .where(eq(actionQueue.id, actionId))
          .limit(1),
        db
          .select({
            id: projects.id,
            workspaceId: projects.workspaceId,
            githubRepo: projects.githubRepo,
            githubInstallationId: projects.githubInstallationId,
            githubDefaultBranch: projects.githubDefaultBranch,
          })
          .from(projects)
          .where(eq(projects.id, projectId))
          .limit(1),
      ]);
      return { action: action ?? null, project: project ?? null };
    },
    claimApprovedAction: async (actionId, projectId) => {
      const db = getDb();
      const [claimed] = await db
        .update(actionQueue)
        .set({ status: "executing" })
        .where(
          and(
            eq(actionQueue.id, actionId),
            eq(actionQueue.projectId, projectId),
            eq(actionQueue.status, "approved"),
            isNotNull(actionQueue.approvedBy)
          )
        )
        .returning({ id: actionQueue.id });
      return Boolean(claimed);
    },
    markActionFailed: async (actionId, projectId, currentPayload, safeMessage) => {
      const db = getDb();
      await db
        .update(actionQueue)
        .set({
          status: "failed",
          payload: { ...currentPayload, errorMessage: safeMessage },
        })
        .where(
          and(
            eq(actionQueue.id, actionId),
            eq(actionQueue.projectId, projectId)
          )
        );
    },
    markActionCompleted: async (actionId, projectId, values) => {
      const db = getDb();
      await db
        .update(actionQueue)
        .set({
          status: "completed",
          ...(values.githubPrUrl ? { githubPrUrl: values.githubPrUrl } : {}),
          payload: values.payload,
        })
        .where(
          and(
            eq(actionQueue.id, actionId),
            eq(actionQueue.projectId, projectId)
          )
        );
    },
    resolveGitHubTokenForProject: (project) =>
      resolveGitHubTokenForProject(project),
    openPullRequestForFile,
    runDurableStep,
    markWorkflowRun,
    ...(depsOverrides ?? {}),
  };

  const { actionId, projectId, workflowRunId } = payload;
  const { action, project } = await deps.loadActionAndProject(
    actionId,
    projectId
  );

  if (!action || !project) {
    throw new WorkerPolicyError(
      "NOT_FOUND",
      "Action or project not found for PR execution."
    );
  }

  // P0-8: Strictly re-verify HITL approval BEFORE mutating action status or touching GitHub.
  try {
    assertActionApprovedForExecution(action, project);
  } catch (err) {
    const safeMessage = sanitizeUpstreamError(
      err,
      "Action failed HITL approval verification."
    );
    await deps.markWorkflowRun(workflowRunId, "failed", {
      errorMessage: safeMessage,
    });
    throw err;
  }

  const effectiveWorkflowRunId =
    workflowRunId ?? action.workflowRunId ?? undefined;

  // P1-1: Validate targetPath / filePath BEFORE claiming or opening any PR.
  try {
    assertSafeActionPaths(action.payload);
  } catch (err) {
    const safeMessage = sanitizeUpstreamError(
      err,
      "Invalid target path in approved action."
    );
    await deps.markActionFailed(
      action.id,
      project.id,
      action.payload,
      safeMessage
    );
    await deps.markWorkflowRun(effectiveWorkflowRunId, "failed", {
      errorMessage: safeMessage,
    });
    throw err;
  }

  const claimed = await deps.claimApprovedAction(action.id, project.id);
  if (!claimed) {
    const err = new WorkerPolicyError(
      "HITL_CLAIM_FAILED",
      "HITL verification failed: action could not be claimed from approved state."
    );
    await deps.markWorkflowRun(effectiveWorkflowRunId, "failed", {
      errorMessage: err.message,
    });
    throw err;
  }

  try {
    const extracted = extractContentFromActionPayload(action.payload);
    if (extracted && !isSafeRepoFilePath(extracted.filePath)) {
      throw new WorkerPolicyError(
        "INVALID_FILE_PATH",
        "Refusing GitHub PR: extracted filePath is not a safe repo-relative content file."
      );
    }

    const githubToken = await deps.resolveGitHubTokenForProject(project);
    const repoCheck = project.githubRepo
      ? githubRepoSchema.safeParse(project.githubRepo)
      : null;
    const validGithubRepo = repoCheck?.success ? repoCheck.data : null;

    if (validGithubRepo && githubToken && extracted) {
      const branchName = `parrotrank/aeo-${action.id.slice(0, 8)}`;
      const prResult = await deps.runDurableStep(
        effectiveWorkflowRunId,
        "open_github_pr",
        () =>
          deps.openPullRequestForFile({
            repoFullName: validGithubRepo,
            baseBranch: project.githubDefaultBranch ?? "main",
            branchName,
            filePath: extracted.filePath,
            fileContent: extracted.fileContent,
            commitMessage: `chore(aeo): ${action.title}`,
            prTitle: `[ParrotRank AEO] ${action.title}`,
            prBody: [
              action.summary,
              "",
              "---",
              "Generated and approved via **ParrotRank Human-in-the-Loop Approval Queue**.",
            ].join("\n"),
            token: githubToken,
          })
      );

      await deps.markActionCompleted(action.id, project.id, {
        githubPrUrl: prResult.prUrl,
        payload: {
          ...action.payload,
          prNumber: prResult.prNumber,
          branchName: prResult.branchName,
        },
      });

      await deps.markWorkflowRun(effectiveWorkflowRunId, "completed", {
        outputPayload: { githubPrUrl: prResult.prUrl },
      });

      return { githubPrUrl: prResult.prUrl };
    }

    const executionNote = project.githubRepo
      ? deps.isCloudMode()
        ? "Approved & ready for export. Install and link the ParrotRank GitHub App for this repository to auto-open Pull Requests."
        : "Approved & ready for export. Configure GITHUB_APP_ID/GITHUB_APP_PRIVATE_KEY (or GITHUB_TOKEN in self-hosted mode) to auto-open Pull Requests."
      : "Approved & ready to copy/download. Link a GitHub repository in the Hosted & GitHub tab to auto-open Pull Requests.";

    await deps.markActionCompleted(action.id, project.id, {
      payload: {
        ...action.payload,
        exportReady: true,
        executionNote,
      },
    });

    await deps.markWorkflowRun(effectiveWorkflowRunId, "completed", {
      outputPayload: { exportReady: true },
    });

    return { exportReady: true };
  } catch (err) {
    const safeMessage = sanitizeUpstreamError(
      err,
      "Failed to execute approved action."
    );
    await deps.markActionFailed(
      action.id,
      project.id,
      action.payload,
      safeMessage
    );
    await deps.markWorkflowRun(effectiveWorkflowRunId, "failed", {
      errorMessage: safeMessage,
    });
    throw err;
  }
}

export interface AuditProjectRecord {
  id: string;
  workspaceId: string;
  slug: string;
  domain: string;
  brandName: string;
}

export interface AuditTechnicalJobDeps {
  isCloudMode: () => boolean;
  loadProjects: (
    projectId: string | undefined,
    isScheduledCron: boolean
  ) => Promise<AuditProjectRecord[]>;
  assertCloudEntitlement: (
    workspaceId: string,
    feature: "ai_probe" | "create_project"
  ) => Promise<CloudEntitlementResult>;
  assertSpendWithinCap: (
    workspaceId: string,
    planTier: PlanTier
  ) => Promise<SpendCapResult>;
  resolveProviderKeyWithMeta: (
    workspaceId: string,
    provider: ProviderKey,
    options?: ResolveProviderKeyOptions
  ) => Promise<ResolvedProviderKeyResult>;
  recordAiSpendEvent: (input: RecordAiSpendEventInput) => Promise<void>;
  runTechnicalAeoAudit: typeof runTechnicalAeoAudit;
  saveAuditAndPatches: (input: {
    project: AuditProjectRecord;
    workflowRunId?: string;
    report: Awaited<ReturnType<typeof runTechnicalAeoAudit>>;
  }) => Promise<void>;
  runDurableStep: typeof runDurableStep;
  markWorkflowRun: typeof markWorkflowRun;
}

export async function executeAuditTechnicalJob(
  payload: AuditTechnicalPayload,
  depsOverrides?: Partial<AuditTechnicalJobDeps>
): Promise<{ projectsAudited: number; projectsSkipped: number; score: number }> {
  const deps: AuditTechnicalJobDeps = {
    isCloudMode: () => isCloudMode(),
    loadProjects: async (projectId, isScheduledCron) => {
      const db = getDb();
      if (projectId) {
        return db
          .select({
            id: projects.id,
            workspaceId: projects.workspaceId,
            slug: projects.slug,
            domain: projects.domain,
            brandName: projects.brandName,
          })
          .from(projects)
          .where(eq(projects.id, projectId));
      }
      if (isScheduledCron && isCloudMode()) {
        return db
          .select({
            id: projects.id,
            workspaceId: projects.workspaceId,
            slug: projects.slug,
            domain: projects.domain,
            brandName: projects.brandName,
          })
          .from(projects)
          .innerJoin(
            workspaceBilling,
            eq(projects.workspaceId, workspaceBilling.workspaceId)
          )
          .where(
            and(
              inArray(workspaceBilling.status, ["active", "trialing"]),
              ne(workspaceBilling.planTier, "free")
            )
          )
          .orderBy(asc(projects.createdAt))
          .limit(MAX_CRON_AUDIT_PROJECTS);
      }
      return db
        .select({
          id: projects.id,
          workspaceId: projects.workspaceId,
          slug: projects.slug,
          domain: projects.domain,
          brandName: projects.brandName,
        })
        .from(projects)
        .orderBy(asc(projects.createdAt))
        .limit(MAX_CRON_AUDIT_PROJECTS);
    },
    assertCloudEntitlement: (workspaceId, feature) =>
      assertCloudEntitlement(workspaceId, feature),
    assertSpendWithinCap: (workspaceId, planTier) =>
      assertSpendWithinCap(workspaceId, planTier),
    resolveProviderKeyWithMeta,
    recordAiSpendEvent: (input) => recordAiSpendEvent(input),
    runTechnicalAeoAudit,
    saveAuditAndPatches: async ({ project: proj, workflowRunId, report }) => {
      const db = getDb();
      await db.insert(technicalAudits).values({
        projectId: proj.id,
        score: report.score,
        checks: report.checks,
        suggestedPatches: report.suggestedPatches,
      });

      for (const patch of report.suggestedPatches) {
        if (!isSafeRepoFilePath(patch.filePath)) continue;

        const actionType = patch.filePath.includes("llms")
          ? "fix_llms_txt"
          : "fix_json_ld";
        const existingPending = await db
          .select({ id: actionQueue.id })
          .from(actionQueue)
          .where(
            and(
              eq(actionQueue.projectId, proj.id),
              eq(actionQueue.actionType, actionType),
              eq(actionQueue.status, "pending_approval")
            )
          )
          .limit(1);

        if (existingPending.length === 0) {
          await db.insert(actionQueue).values({
            projectId: proj.id,
            workflowRunId: workflowRunId ?? null,
            actionType,
            title: `Fix ${patch.filePath} for ${proj.domain}`,
            summary: patch.description,
            payload: {
              filePath: patch.filePath,
              unifiedDiff: patch.unifiedDiff,
            },
            status: "pending_approval",
          });
        }
      }
    },
    runDurableStep,
    markWorkflowRun,
    ...(depsOverrides ?? {}),
  };

  const { workflowRunId, projectId, trigger } = payload;
  const isScheduledCron =
    trigger === "cron" || (!projectId && trigger !== "manual");

  await deps.markWorkflowRun(workflowRunId, "running");

  try {
    const targetProjects = await deps.loadProjects(projectId, isScheduledCron);
    const cloud = deps.isCloudMode();
    const entitlementCache = new Map<string, CloudEntitlementResult>();

    let audited = 0;
    let skipped = 0;
    let latestScore = 0;

    for (const proj of targetProjects) {
      let entitlement: CloudEntitlementResult | undefined;
      if (cloud) {
        // Weekly cron skips free/revoked/expired-trial unpaid workspaces;
        // manual single-project audits allow baseline free + paid while blocking revoked/expired.
        const feature = isScheduledCron ? "ai_probe" : "create_project";
        const cacheKey = `${proj.workspaceId}:${feature}`;
        entitlement = entitlementCache.get(cacheKey);
        if (!entitlement) {
          entitlement = await deps.assertCloudEntitlement(
            proj.workspaceId,
            feature
          );
          entitlementCache.set(cacheKey, entitlement);
        }
        if (!entitlement.allowed) {
          skipped += 1;
          if (!isScheduledCron && projectId) {
            throw new WorkerPolicyError(
              entitlement.code,
              entitlement.reason ?? "Workspace subscription is inactive."
            );
          }
          continue;
        }
      }

      try {
        let firecrawlApiKey: string | undefined;
        let firecrawlSource: ResolvedProviderKeyResult["source"] = "missing";
        try {
          const spendCap =
            cloud && entitlement
              ? await deps.assertSpendWithinCap(
                  proj.workspaceId,
                  entitlement.planTier
                )
              : undefined;
          const resolvedFirecrawl = await deps.resolveProviderKeyWithMeta(
            proj.workspaceId,
            "firecrawl",
            {
              feature: "ai_probe",
              ...(isScheduledCron && entitlement ? { entitlement } : {}),
              ...(spendCap ? { spendCap } : {}),
            }
          );
          if (resolvedFirecrawl.apiKey) {
            firecrawlApiKey = resolvedFirecrawl.apiKey;
            firecrawlSource = resolvedFirecrawl.source;
          }
        } catch (firecrawlErr) {
          console.warn(
            `[parrotrank/worker] Skipping optional Firecrawl lookup for project=${proj.id}: ${sanitizeUpstreamError(firecrawlErr)}`
          );
        }

        const report = await deps.runDurableStep(
          workflowRunId,
          `audit_${proj.slug}`,
          () =>
            deps.runTechnicalAeoAudit({
              domain: proj.domain,
              brandName: proj.brandName,
              ...(firecrawlApiKey ? { firecrawlApiKey } : {}),
            })
        );

        if (report.usedFirecrawl && firecrawlSource === "platform") {
          await deps.recordAiSpendEvent({
            workspaceId: proj.workspaceId,
            projectId: proj.id,
            provider: "firecrawl",
            operation: "technical_audit_fallback",
            costMicrocents: FIRECRAWL_SCRAPE_COST_MICROCENTS,
          });
        }

        await deps.saveAuditAndPatches({
          project: proj,
          workflowRunId,
          report,
        });

        audited += 1;
        latestScore = report.score;
      } catch (projectErr) {
        if (isScheduledCron) {
          console.warn(
            `[parrotrank/worker] Skipping failed cron technical audit for project=${proj.id}: ${sanitizeUpstreamError(projectErr)}`
          );
          continue;
        }
        throw projectErr;
      }
    }

    const output = {
      projectsAudited: audited,
      projectsSkipped: skipped,
      score: latestScore,
    };

    await deps.markWorkflowRun(workflowRunId, "completed", {
      outputPayload: output,
    });
    return output;
  } catch (err) {
    await deps.markWorkflowRun(workflowRunId, "failed", {
      errorMessage: sanitizeUpstreamError(err, "Technical AEO audit failed."),
    });
    throw err;
  }
}

export interface MaintenancePruneResult {
  publicScansDeleted: number;
  botEventsDeleted: number;
  oauthTokensDeleted: number;
  verificationsDeleted: number;
}

function extractRowCount(result: unknown): number {
  if (
    result &&
    typeof result === "object" &&
    "rowCount" in result &&
    typeof (result as { rowCount?: unknown }).rowCount === "number"
  ) {
    return (result as { rowCount: number }).rowCount;
  }
  return 0;
}

/**
 * Nightly DB hygiene job (`02:30 UTC`):
 * - Deletes expired `public_scans` older than 7 days
 * - Deletes `bot_events` older than 90 days
 * - Deletes expired or revoked `oauth_tokens` older than 30 days
 * - Deletes expired `verification` rows older than 7 days
 */
export async function runMaintenancePrune(options?: {
  now?: Date;
  db?: ParrotRankDb;
}): Promise<MaintenancePruneResult> {
  const db = options?.db ?? getDb();
  const now = options?.now ?? new Date();
  const msPerDay = 24 * 60 * 60 * 1000;
  const sevenDaysAgo = new Date(now.getTime() - 7 * msPerDay);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * msPerDay);
  const ninetyDaysAgo = new Date(now.getTime() - 90 * msPerDay);

  const [scansRes, botEventsRes, oauthTokensRes, verificationsRes] =
    await Promise.all([
      db
        .delete(publicScans)
        .where(lt(publicScans.expiresAt, sevenDaysAgo)),
      db
        .delete(botEvents)
        .where(lt(botEvents.createdAt, ninetyDaysAgo)),
      db
        .delete(oauthToken)
        .where(
          or(
            and(
              isNotNull(oauthToken.revokedAt),
              lt(oauthToken.revokedAt, thirtyDaysAgo)
            ),
            and(
              lt(oauthToken.expiresAt, thirtyDaysAgo),
              isNotNull(oauthToken.refreshExpiresAt),
              lt(oauthToken.refreshExpiresAt, thirtyDaysAgo)
            ),
            and(
              lt(oauthToken.expiresAt, thirtyDaysAgo),
              isNull(oauthToken.refreshExpiresAt)
            )
          )
        ),
      db
        .delete(verification)
        .where(lt(verification.expiresAt, sevenDaysAgo)),
    ]);

  const result: MaintenancePruneResult = {
    publicScansDeleted: extractRowCount(scansRes),
    botEventsDeleted: extractRowCount(botEventsRes),
    oauthTokensDeleted: extractRowCount(oauthTokensRes),
    verificationsDeleted: extractRowCount(verificationsRes),
  };

  console.log(
    `[parrotrank/worker] Nightly DB prune completed: public_scans=${result.publicScansDeleted}, bot_events=${result.botEventsDeleted}, oauth_tokens=${result.oauthTokensDeleted}, verifications=${result.verificationsDeleted}`
  );

  return result;
}

// ============================================================================
// Worker Queue Registration
// ============================================================================

export async function registerWorkers(boss: PgBoss): Promise<void> {
  for (const queueName of [
    ...Object.values(WORKFLOW_QUEUES),
    MAINTENANCE_PRUNE_QUEUE,
  ]) {
    await boss.createQueue(queueName);
  }

  // Nightly 02:30 UTC DB hygiene pruning
  await boss.schedule(MAINTENANCE_PRUNE_QUEUE, "30 2 * * *", {}, { tz: "UTC" });

  // Daily 03:00 UTC multi-LLM visibility sweep across entitled active projects
  await boss.schedule(
    WORKFLOW_QUEUES.VISIBILITY_SWEEP,
    "0 3 * * *",
    { trigger: "cron" },
    { tz: "UTC" }
  );

  // Weekly Sunday 04:00 UTC technical AEO audit across entitled projects
  await boss.schedule(
    WORKFLOW_QUEUES.AUDIT_TECHNICAL,
    "0 4 * * 0",
    { trigger: "cron" },
    { tz: "UTC" }
  );

  // 0. Nightly DB Hygiene Pruning
  await boss.work(MAINTENANCE_PRUNE_QUEUE, async () => {
    await runMaintenancePrune();
  });

  // 1. Visibility Sweep Fan-Out
  await boss.work<SweepJobPayload>(
    WORKFLOW_QUEUES.VISIBILITY_SWEEP,
    async (jobs) => {
      for (const job of jobs) {
        try {
          await executeVisibilitySweepJob(job.data ?? {}, {
            sendProbe: async (probePayload) => {
              await boss.send(WORKFLOW_QUEUES.VISIBILITY_PROBE, probePayload, {
                retryLimit: 3,
                retryBackoff: true,
              });
            },
          });
        } catch (err) {
          if (err instanceof WorkerPolicyError) {
            console.warn(
              `[parrotrank/worker] Non-retriable visibility.sweep rejection (${err.code}): ${sanitizeUpstreamError(err)}`
            );
            continue;
          }
          throw new Error(sanitizeUpstreamError(err, "Visibility sweep failed."));
        }
      }
    }
  );

  // 2. Grounded Multi-LLM Visibility Probe
  await boss.work<ProbeJobPayload>(
    WORKFLOW_QUEUES.VISIBILITY_PROBE,
    async (jobs) => {
      for (const job of jobs) {
        try {
          await executeVisibilityProbeJob(job.data, {
            sendCitationsAnalyze: async (citationPayload) => {
              await boss.send(
                WORKFLOW_QUEUES.CITATIONS_ANALYZE,
                citationPayload,
                { retryLimit: 2, retryBackoff: true }
              );
            },
          });
        } catch (err) {
          if (err instanceof WorkerPolicyError) {
            console.warn(
              `[parrotrank/worker] Non-retriable visibility.probe rejection (${err.code}): ${sanitizeUpstreamError(err)}`
            );
            continue;
          }
          throw new Error(sanitizeUpstreamError(err, "Visibility probe failed."));
        }
      }
    }
  );

  // 3. Off-Site Citation Radar Analyzer
  await boss.work<CitationsAnalyzePayload>(
    WORKFLOW_QUEUES.CITATIONS_ANALYZE,
    async (jobs) => {
      for (const job of jobs) {
        const {
          visibilityCheckId,
          projectId,
          citations,
          brandCited,
          competitorsMentioned,
        } = job.data;
        const db = getDb();

        const [project] = await db
          .select()
          .from(projects)
          .where(eq(projects.id, projectId))
          .limit(1);
        if (!project) continue;

        const competitorDomains = project.competitors.map((c) => c.domain);

        for (const citation of citations) {
          if (!isSafeHttpUrl(citation.url)) continue;

          const sourceType = classifyCitationSource(
            citation.url,
            project.domain,
            competitorDomains
          );
          const domain = extractHostname(citation.url);
          const isOwn = sourceType === "own_site";
          const urlCitesBrand = isOwn || brandCited;

          const matchedCompetitors = project.competitors
            .filter(
              (comp) =>
                domain.includes(comp.domain.toLowerCase()) ||
                competitorsMentioned.includes(comp.name)
            )
            .map((c) => c.name);

          const opportunityScore = calculateOpportunityScore({
            sourceType,
            citesBrand: urlCitesBrand,
            competitorCount: matchedCompetitors.length,
          });

          const [existing] = await db
            .select()
            .from(citationSources)
            .where(
              and(
                eq(citationSources.projectId, projectId),
                eq(citationSources.url, citation.url)
              )
            )
            .limit(1);

          if (existing) {
            const mergedCompetitors = Array.from(
              new Set([...existing.citesCompetitors, ...matchedCompetitors])
            );
            await db
              .update(citationSources)
              .set({
                visibilityCheckId,
                pageTitle: citation.title ?? existing.pageTitle,
                snippet: citation.snippet ?? existing.snippet,
                citesBrand: existing.citesBrand || urlCitesBrand,
                citesCompetitors: mergedCompetitors,
                opportunityScore: Math.max(
                  existing.opportunityScore,
                  opportunityScore
                ),
                lastSeenAt: new Date(),
              })
              .where(eq(citationSources.id, existing.id));
          } else {
            await db.insert(citationSources).values({
              visibilityCheckId,
              projectId,
              url: citation.url,
              domain,
              sourceType,
              pageTitle: citation.title,
              snippet: citation.snippet,
              citesBrand: urlCitesBrand,
              citesCompetitors: matchedCompetitors,
              opportunityScore,
              status: "open",
            });
          }
        }
      }
    }
  );

  // 4. Live Technical AEO Site Auditor
  await boss.work<AuditTechnicalPayload>(
    WORKFLOW_QUEUES.AUDIT_TECHNICAL,
    async (jobs) => {
      for (const job of jobs) {
        try {
          await executeAuditTechnicalJob(job.data ?? {});
        } catch (err) {
          if (err instanceof WorkerPolicyError) {
            console.warn(
              `[parrotrank/worker] Non-retriable audit.technical rejection (${err.code}): ${sanitizeUpstreamError(err)}`
            );
            continue;
          }
          throw new Error(
            sanitizeUpstreamError(err, "Technical AEO audit failed.")
          );
        }
      }
    }
  );

  // 5. AEO Comparison / Alternative Page Generator (pauses at waiting_approval)
  await boss.work<ComparisonJobPayload>(
    WORKFLOW_QUEUES.CONTENT_COMPARISON,
    async (jobs) => {
      for (const job of jobs) {
        try {
          await executeComparisonJob(job.data);
        } catch (err) {
          if (err instanceof WorkerPolicyError) {
            console.warn(
              `[parrotrank/worker] Non-retriable content.comparison rejection (${err.code}): ${sanitizeUpstreamError(err)}`
            );
            continue;
          }
          throw new Error(
            sanitizeUpstreamError(err, "Comparison page generation failed.")
          );
        }
      }
    }
  );

  // 6. Execute Approved Action -> Open GitHub Pull Request (or mark ready for export)
  await boss.work<ExecutePrJobPayload>(
    WORKFLOW_QUEUES.ACTION_EXECUTE_PR,
    async (jobs) => {
      for (const job of jobs) {
        try {
          await executePrActionJob(job.data);
        } catch (err) {
          if (err instanceof WorkerPolicyError) {
            console.warn(
              `[parrotrank/worker] Non-retriable action.execute_pr rejection (${err.code}): ${sanitizeUpstreamError(err)}`
            );
            continue;
          }
          throw new Error(
            sanitizeUpstreamError(err, "Failed to execute approved action.")
          );
        }
      }
    }
  );
}
