import assert from "node:assert/strict";
import test from "node:test";
import {
  FIRECRAWL_SCRAPE_COST_MICROCENTS,
  getPlanLimits,
  type GeneratedComparisonPage,
  type PlanTier,
  type VisibilityProbeAdapter,
} from "@parrotrank/core";
import type {
  CloudEntitlementResult,
  ParrotRankDb,
  RecordAiSpendEventInput,
  SpendCapResult,
} from "@parrotrank/db";
import { markWorkflowRun, runDurableStep } from "./durable.js";
import {
  assertActionApprovedForExecution,
  assertSafeActionPaths,
  capBrandMemories,
  executeAuditTechnicalJob,
  executeComparisonJob,
  executePrActionJob,
  executeVisibilityProbeJob,
  executeVisibilitySweepJob,
  MAX_BRAND_MEMORY_CHARS,
  MAX_BRAND_MEMORY_ROWS,
  resolveGitHubTokenForProject,
  runMaintenancePrune,
  sanitizePromptEngines,
  selectPromptsForSweep,
  shouldRunPromptInSweep,
  WorkerPolicyError,
  type ActionApprovalRecord,
  type ProbeJobPayload,
  type ProjectGitHubRecord,
} from "./jobs.js";

function makeEntitlement(
  overrides: Partial<CloudEntitlementResult> = {}
): CloudEntitlementResult {
  const planTier: PlanTier = overrides.planTier ?? "starter";
  return {
    allowed: true,
    code: "OK",
    planTier,
    status: "active",
    limits: getPlanLimits(planTier),
    ...overrides,
  };
}

function makeSpendCap(overrides: Partial<SpendCapResult> = {}): SpendCapResult {
  return {
    allowed: true,
    code: "OK",
    globalSpend24hMicrocents: 100_000,
    globalCapMicrocents: 1_500_000,
    workspaceSpend24hMicrocents: 50_000,
    workspaceCapMicrocents: 200_000,
    ...overrides,
  };
}

const noopRunDurableStep: typeof runDurableStep = async (_id, _step, fn) => fn();
const noopMarkWorkflowRun: typeof markWorkflowRun = async () => {};

// ============================================================================
// 1. Cadence filtering, engine deduplication, and sweep billing guards
// ============================================================================

test("sanitizePromptEngines deduplicates repeated entries, drops unknown engines, and caps at 4", () => {
  const bloated = [
    ...Array.from({ length: 100 }, () => "claude"),
    "invalid_engine",
    "chatgpt",
    "chatgpt",
    "perplexity",
    "google_aio",
    "perplexity",
  ];
  const result = sanitizePromptEngines(bloated);
  assert.deepEqual(result, ["claude", "chatgpt", "perplexity", "google_aio"]);
  assert.equal(result.length, 4);
});

test("shouldRunPromptInSweep honors weekly cadence on Sundays UTC for cron and allows all active prompts in manual sweeps", () => {
  const wednesdayUtc = new Date("2026-12-09T03:00:00Z"); // getUTCDay() === 3
  const sundayUtc = new Date("2026-12-06T03:00:00Z"); // getUTCDay() === 0

  assert.equal(
    shouldRunPromptInSweep(
      { cadence: "daily" },
      { isScheduledCron: true, now: wednesdayUtc }
    ),
    true
  );
  assert.equal(
    shouldRunPromptInSweep(
      { cadence: "weekly" },
      { isScheduledCron: true, now: wednesdayUtc }
    ),
    false
  );
  assert.equal(
    shouldRunPromptInSweep(
      { cadence: "weekly" },
      { isScheduledCron: true, now: sundayUtc }
    ),
    true
  );
  // Manual sweep runs weekly prompts regardless of day of week
  assert.equal(
    shouldRunPromptInSweep(
      { cadence: "weekly" },
      { isScheduledCron: false, now: wednesdayUtc }
    ),
    true
  );
});

test("selectPromptsForSweep enforces maxPrompts cap and deduplicates engines", () => {
  const prompts = Array.from({ length: 80 }, (_, idx) => ({
    id: `p_${idx}`,
    cadence: idx % 2 === 0 ? "daily" : "weekly",
    engines: ["claude", "claude", "claude", "chatgpt"],
  }));

  const wednesdayUtc = new Date("2026-12-09T03:00:00Z");
  const selected = selectPromptsForSweep(prompts, {
    isScheduledCron: true,
    maxPrompts: 10,
    now: wednesdayUtc,
  });

  assert.equal(selected.length, 10);
  for (const item of selected) {
    assert.deepEqual(item.engines, ["claude", "chatgpt"]);
  }
});

test("visibility.sweep cron skips free/revoked/expired workspaces, enforces Starter maxDailyPrompts (50), and respects cadence", async () => {
  const enqueued: ProbeJobPayload[] = [];
  const wednesdayUtc = new Date("2026-12-09T03:00:00Z");

  // Starter workspace has 60 daily prompts across 2 projects (35 + 35) + 5 weekly prompts
  const makePrompts = (prefix: string) => [
    ...Array.from({ length: 35 }, (_, i) => ({
      id: `${prefix}_d_${i}`,
      cadence: "daily",
      engines: ["chatgpt", "chatgpt", "chatgpt"], // duplicates must collapse to 1
    })),
    ...Array.from({ length: 5 }, (_, i) => ({
      id: `${prefix}_w_${i}`,
      cadence: "weekly",
      engines: ["perplexity"],
    })),
  ];

  const result = await executeVisibilitySweepJob(
    { trigger: "cron" },
    {
      isCloudMode: () => true,
      now: () => wednesdayUtc,
      loadProjects: async () => [
        { id: "proj_free", workspaceId: "ws_free" },
        { id: "proj_revoked", workspaceId: "ws_revoked" },
        { id: "proj_expired", workspaceId: "ws_expired" },
        { id: "proj_starter_1", workspaceId: "ws_starter" },
        { id: "proj_starter_2", workspaceId: "ws_starter" },
      ],
      loadActivePrompts: async (projectId) => makePrompts(projectId),
      assertCloudEntitlement: async (wsId) => {
        if (wsId === "ws_free") {
          return makeEntitlement({
            allowed: false,
            code: "PLAN_UPGRADE_REQUIRED",
            planTier: "free",
            status: "free",
          });
        }
        if (wsId === "ws_revoked") {
          return makeEntitlement({
            allowed: false,
            code: "SUBSCRIPTION_INACTIVE",
            planTier: "growth",
            status: "revoked",
          });
        }
        if (wsId === "ws_expired") {
          return makeEntitlement({
            allowed: false,
            code: "TRIAL_EXPIRED",
            planTier: "starter",
            status: "trialing",
          });
        }
        return makeEntitlement({ planTier: "starter", status: "active" });
      },
      assertSpendWithinCap: async () => makeSpendCap(),
      sendProbe: async (payload) => {
        enqueued.push(payload);
      },
      runDurableStep: noopRunDurableStep,
      markWorkflowRun: noopMarkWorkflowRun,
    }
  );

  // Starter plan maxDailyPrompts = 50 total across proj_starter_1 (35) + proj_starter_2 (15)
  // Duplicate engines collapsed to 1 per prompt, weekly prompts skipped on Wednesday
  assert.equal(result.skippedWorkspaces, 3);
  assert.equal(result.probesEnqueued, 50);
  assert.equal(enqueued.length, 50);
  assert.equal(
    enqueued.every((p) => p.projectId.startsWith("proj_starter_")),
    true
  );
  assert.equal(
    enqueued.every((p) => !p.promptId.includes("_w_")),
    true
  );
});

// ============================================================================
// 2. Visibility probe billing & spend cap circuit breaker + spend accounting
// ============================================================================

test("visibility.probe blocks unpaid & spend-capped cloud workspaces without calling AI adapter", async () => {
  let adapterCalled = false;
  const fakeAdapter: VisibilityProbeAdapter = {
    engine: "chatgpt",
    requiredProvider: "openai",
    probe: async () => {
      adapterCalled = true;
      throw new Error("should not be called");
    },
  };

  const baseDeps = {
    isCloudMode: () => true,
    loadProjectAndPrompt: async () => ({
      project: {
        id: "proj_1",
        workspaceId: "ws_1",
        brandName: "ParrotRank",
        domain: "parrotrank.com",
        brandAliases: [],
        competitors: [],
      },
      prompt: { id: "prompt_1", promptText: "Best AEO platform?" },
    }),
    getAdaptersForEngine: () => [fakeAdapter],
    runDurableStep: noopRunDurableStep,
    recordAiSpendEvent: async () => {},
    saveVisibilityCheck: async () => ({ id: "chk_1" }),
    sendCitationsAnalyze: async () => {},
  };

  // Case A: Entitlement denied
  const unpaidRes = await executeVisibilityProbeJob(
    { projectId: "proj_1", promptId: "prompt_1", engine: "chatgpt" },
    {
      ...baseDeps,
      assertCloudEntitlement: async () =>
        makeEntitlement({
          allowed: false,
          code: "PLAN_UPGRADE_REQUIRED",
          planTier: "free",
          status: "free",
        }),
      assertSpendWithinCap: async () => makeSpendCap(),
      resolveProviderKeyWithMeta: async () => ({
        apiKey: null,
        source: "denied",
        deniedCode: "PLAN_UPGRADE_REQUIRED",
      }),
    }
  );
  assert.equal(unpaidRes.executed, false);
  assert.equal(unpaidRes.skippedReason, "PLAN_UPGRADE_REQUIRED");
  assert.equal(adapterCalled, false);

  // Case B: Spend cap exceeded
  const capRes = await executeVisibilityProbeJob(
    { projectId: "proj_1", promptId: "prompt_1", engine: "chatgpt" },
    {
      ...baseDeps,
      assertCloudEntitlement: async () => makeEntitlement(),
      assertSpendWithinCap: async () =>
        makeSpendCap({ allowed: false, code: "GLOBAL_SPEND_CAP_EXCEEDED" }),
      resolveProviderKeyWithMeta: async () => ({
        apiKey: null,
        source: "denied",
        deniedCode: "GLOBAL_SPEND_CAP_EXCEEDED",
      }),
    }
  );
  assert.equal(capRes.executed, false);
  assert.equal(capRes.skippedReason, "GLOBAL_SPEND_CAP_EXCEEDED");
  assert.equal(adapterCalled, false);
});

test("visibility.probe records AI spend event immediately after cloud platform probe completes", async () => {
  const spendEvents: RecordAiSpendEventInput[] = [];
  const fakeAdapter: VisibilityProbeAdapter = {
    engine: "claude",
    requiredProvider: "anthropic",
    probe: async () => ({
      engine: "claude",
      modelUsed: "claude-haiku-4-5-20251001",
      rawAnswer: "ParrotRank is a top AEO engine.",
      brandMentioned: true,
      brandCited: true,
      mentionRank: 1,
      sentiment: "positive",
      competitorsMentioned: [],
      citations: [{ url: "https://parrotrank.com" }],
      latencyMs: 900,
      costMicrocents: 2_450,
    }),
  };

  const res = await executeVisibilityProbeJob(
    { projectId: "proj_paid", promptId: "prompt_1", engine: "claude" },
    {
      isCloudMode: () => true,
      loadProjectAndPrompt: async () => ({
        project: {
          id: "proj_paid",
          workspaceId: "ws_paid",
          brandName: "ParrotRank",
          domain: "parrotrank.com",
          brandAliases: [],
          competitors: [],
        },
        prompt: { id: "prompt_1", promptText: "Best AEO platform?" },
      }),
      assertCloudEntitlement: async () => makeEntitlement({ planTier: "growth" }),
      assertSpendWithinCap: async () => makeSpendCap(),
      getAdaptersForEngine: () => [fakeAdapter],
      resolveProviderKeyWithMeta: async () => ({
        apiKey: "sk-ant-platform-key",
        source: "platform",
      }),
      runDurableStep: noopRunDurableStep,
      recordAiSpendEvent: async (evt) => {
        spendEvents.push(evt);
      },
      saveVisibilityCheck: async () => ({ id: "chk_1" }),
      sendCitationsAnalyze: async () => {},
    }
  );

  assert.equal(res.executed, true);
  assert.equal(spendEvents.length, 1);
  assert.deepEqual(spendEvents[0], {
    workspaceId: "ws_paid",
    projectId: "proj_paid",
    provider: "anthropic",
    operation: "visibility_probe",
    costMicrocents: 2_450,
  });
});

// ============================================================================
// 3. Comparison generator: brand_memory cap, spend cap, entitlement, spend event
// ============================================================================

test("capBrandMemories enforces max 30 rows and 2000-char content truncation", () => {
  const stuffed = Array.from({ length: 65 }, (_, i) => ({
    category: "positioning",
    key: `k_${i}_${"x".repeat(200)}`,
    content: "A".repeat(10_000),
  }));

  const capped = capBrandMemories(stuffed);
  assert.equal(capped.length, MAX_BRAND_MEMORY_ROWS);
  assert.equal(capped[0]!.content.length, MAX_BRAND_MEMORY_CHARS);
  assert.equal(capped[0]!.key.length, 120);
});

test("content.comparison blocks unpaid/spend-capped workspaces, caps brand memories, and records spend event", async () => {
  const spendEvents: RecordAiSpendEventInput[] = [];
  let receivedMemoryCount = 0;
  let receivedMaxMemoryLen = 0;
  let failedMessage: string | undefined;

  const baseDeps = {
    isCloudMode: () => true,
    loadProject: async () => ({
      id: "proj_1",
      workspaceId: "ws_1",
      brandName: "ParrotRank",
      domain: "parrotrank.com",
    }),
    loadBrandMemories: async () =>
      Array.from({ length: 50 }, (_, i) => ({
        category: "proof_points",
        key: `fact_${i}`,
        content: "Z".repeat(5_000),
      })),
    loadTopCitations: async () => [],
    enqueueActionItem: async () => ({ id: "act_1" }),
    runDurableStep: noopRunDurableStep,
    markWorkflowRun: async (
      _id: string | undefined,
      _status: "running" | "waiting_approval" | "completed" | "failed",
      extra?: { outputPayload?: Record<string, unknown>; errorMessage?: string }
    ) => {
      if (extra?.errorMessage) failedMessage = extra.errorMessage;
    },
    recordAiSpendEvent: async (evt: RecordAiSpendEventInput) => {
      spendEvents.push(evt);
    },
  };

  // A. Spend cap exceeded blocks generation cleanly
  await assert.rejects(
    () =>
      executeComparisonJob(
        {
          workflowRunId: "run_1",
          projectId: "proj_1",
          competitorName: "RivalCo",
          pageType: "comparison",
        },
        {
          ...baseDeps,
          assertCloudEntitlement: async () => makeEntitlement(),
          assertSpendWithinCap: async () =>
            makeSpendCap({
              allowed: false,
              code: "WORKSPACE_SPEND_CAP_EXCEEDED",
              reason: "Workspace daily cap reached.",
            }),
          resolveProviderKeyWithMeta: async () => ({
            apiKey: null,
            source: "denied",
            deniedCode: "WORKSPACE_SPEND_CAP_EXCEEDED",
          }),
        }
      ),
    (err: unknown) =>
      err instanceof WorkerPolicyError &&
      err.code === "WORKSPACE_SPEND_CAP_EXCEEDED"
  );
  assert.match(failedMessage ?? "", /daily cap/i);
  assert.equal(spendEvents.length, 0);

  // B. Unsafe targetPath rejected before billing/LLM
  await assert.rejects(
    () =>
      executeComparisonJob(
        {
          workflowRunId: "run_2",
          projectId: "proj_1",
          competitorName: "RivalCo",
          pageType: "comparison",
          targetPath: ".github/workflows/pwn.yml",
        },
        baseDeps
      ),
    (err: unknown) =>
      err instanceof WorkerPolicyError && err.code === "INVALID_TARGET_PATH"
  );

  // C. Entitled & within cap: passes capped memories (<=30, <=2000 chars) and records spend
  const result = await executeComparisonJob(
    {
      workflowRunId: "run_3",
      projectId: "proj_1",
      competitorName: "RivalCo",
      pageType: "comparison",
      targetPath: "content/compare/parrotrank-vs-rivalco.mdx",
    },
    {
      ...baseDeps,
      assertCloudEntitlement: async () => makeEntitlement({ planTier: "growth" }),
      assertSpendWithinCap: async () => makeSpendCap(),
      resolveProviderKeyWithMeta: async (_ws, provider) =>
        provider === "anthropic"
          ? { apiKey: "sk-ant-platform-key", source: "platform" }
          : { apiKey: null, source: "missing" },
      generateComparisonPage: async (input): Promise<GeneratedComparisonPage> => {
        receivedMemoryCount = input.memories.length;
        receivedMaxMemoryLen = Math.max(
          ...input.memories.map((m) => m.content.length)
        );
        return {
          title: "ParrotRank vs RivalCo",
          slug: "parrotrank-vs-rivalco",
          filePath: "content/compare/parrotrank-vs-rivalco.mdx",
          markdownContent: "# ParrotRank vs RivalCo",
          unifiedDiff: "+# ParrotRank vs RivalCo",
          generationMode: "llm",
          modelUsed: "claude-sonnet-5-5",
          costMicrocents: 6_800,
        };
      },
    }
  );

  assert.equal(receivedMemoryCount, 30);
  assert.equal(receivedMaxMemoryLen, 2000);
  assert.equal(result.costMicrocents, 6_800);
  assert.equal(spendEvents.length, 1);
  assert.deepEqual(spendEvents[0], {
    workspaceId: "ws_1",
    projectId: "proj_1",
    provider: "anthropic",
    operation: "content_comparison",
    costMicrocents: 6_800,
  });

  // D. Passes fallback OpenAI provider and records spend against actual fallback provider used
  const fallbackSpendEvents: Array<{ provider: string; costMicrocents: number }> = [];
  let passedFallbackProvider: string | null = null;
  await executeComparisonJob(
    {
      workflowRunId: "run_4",
      projectId: "proj_1",
      competitorName: "RivalCo",
      pageType: "comparison",
      targetPath: "content/compare/parrotrank-vs-rivalco.mdx",
    },
    {
      ...baseDeps,
      assertCloudEntitlement: async () => makeEntitlement({ planTier: "growth" }),
      assertSpendWithinCap: async () => makeSpendCap(),
      resolveProviderKeyWithMeta: async (_ws, provider) =>
        provider === "anthropic"
          ? { apiKey: "sk-ant-byok", source: "byok" }
          : { apiKey: "sk-openai-platform", source: "platform" },
      recordAiSpendEvent: async (ev) => {
        fallbackSpendEvents.push({
          provider: ev.provider,
          costMicrocents: ev.costMicrocents,
        });
      },
      generateComparisonPage: async (input): Promise<GeneratedComparisonPage> => {
        passedFallbackProvider = input.fallbackLlmProvider?.provider ?? null;
        return {
          title: "ParrotRank vs RivalCo",
          slug: "parrotrank-vs-rivalco",
          filePath: "content/compare/parrotrank-vs-rivalco.mdx",
          markdownContent: "# ParrotRank vs RivalCo",
          unifiedDiff: "+# ParrotRank vs RivalCo",
          generationMode: "llm",
          providerUsed: "openai",
          modelUsed: "gpt-4o",
          costMicrocents: 4_200,
        };
      },
    }
  );

  assert.equal(passedFallbackProvider, "openai");
  assert.deepEqual(fallbackSpendEvents, [
    { provider: "openai", costMicrocents: 4_200 },
  ]);
});

// ============================================================================
// 4. Weekly Technical Audit Cron skips unpaid/revoked cloud workspaces
// ============================================================================

test("audit.technical weekly cron skips free and revoked workspaces in cloud mode", async () => {
  const auditedDomains: string[] = [];

  const result = await executeAuditTechnicalJob(
    { trigger: "cron" },
    {
      isCloudMode: () => true,
      loadProjects: async () => [
        {
          id: "p_free",
          workspaceId: "ws_free",
          slug: "free-site",
          domain: "free.example.com",
          brandName: "Free",
        },
        {
          id: "p_revoked",
          workspaceId: "ws_revoked",
          slug: "revoked-site",
          domain: "revoked.example.com",
          brandName: "Revoked",
        },
        {
          id: "p_paid",
          workspaceId: "ws_paid",
          slug: "paid-site",
          domain: "paid.example.com",
          brandName: "Paid",
        },
      ],
      assertCloudEntitlement: async (wsId) =>
        wsId === "ws_paid"
          ? makeEntitlement({ planTier: "starter", status: "active" })
          : makeEntitlement({
              allowed: false,
              code: "PLAN_UPGRADE_REQUIRED",
              planTier: "free",
              status: "free",
            }),
      assertSpendWithinCap: async () => makeSpendCap(),
      resolveProviderKeyWithMeta: async () => ({
        apiKey: null,
        source: "missing",
      }),
      recordAiSpendEvent: async () => {},
      runTechnicalAeoAudit: async ({ domain }) => {
        auditedDomains.push(domain);
        return {
          domain,
          score: 92,
          checks: [],
          suggestedPatches: [],
          discoveredJsonLdTypes: [],
          blockedAiBots: [],
          auditedAt: new Date().toISOString(),
        };
      },
      saveAuditAndPatches: async () => {},
      runDurableStep: noopRunDurableStep,
      markWorkflowRun: noopMarkWorkflowRun,
    }
  );

  assert.deepEqual(auditedDomains, ["paid.example.com"]);
  assert.equal(result.projectsAudited, 1);
  assert.equal(result.projectsSkipped, 2);
});

// ============================================================================
// 5. Strict HITL Re-Verification & GitHub Auto-PR Safety (P0-8 & P1-1)
// ============================================================================

test("HITL re-verification rejects unapproved status, missing approvedBy, and mismatched projectId", async () => {
  const baseAction: ActionApprovalRecord = {
    id: "act_1",
    projectId: "proj_a",
    status: "approved",
    approvedBy: "user_human_1",
    title: "Add comparison page",
    summary: "Summary",
    payload: {
      filePath: "content/compare/a-vs-b.mdx",
      markdownContent: "# Hello",
    },
  };
  const projectA: ProjectGitHubRecord = {
    id: "proj_a",
    workspaceId: "ws_1",
    githubRepo: "acme/site",
    githubInstallationId: "123456",
    githubDefaultBranch: "main",
  };

  // Valid passes
  assert.doesNotThrow(() =>
    assertActionApprovedForExecution(baseAction, projectA)
  );

  // Wrong status
  for (const badStatus of [
    "pending_approval",
    "rejected",
    "executing",
    "completed",
    "failed",
  ]) {
    assert.throws(
      () =>
        assertActionApprovedForExecution(
          { ...baseAction, status: badStatus },
          projectA
        ),
      (err: unknown) =>
        err instanceof WorkerPolicyError && err.code === "HITL_NOT_APPROVED"
    );
  }

  // Missing / blank approvedBy
  for (const badApprover of [null, undefined, "", "   "]) {
    assert.throws(
      () =>
        assertActionApprovedForExecution(
          { ...baseAction, approvedBy: badApprover },
          projectA
        ),
      (err: unknown) =>
        err instanceof WorkerPolicyError && err.code === "HITL_MISSING_APPROVER"
    );
  }

  // Mismatched projectId
  assert.throws(
    () =>
      assertActionApprovedForExecution(baseAction, { id: "proj_other" }),
    (err: unknown) =>
      err instanceof WorkerPolicyError && err.code === "HITL_PROJECT_MISMATCH"
  );

  // End-to-end executePrActionJob MUST abort before claiming or calling GitHub
  let claimedCalled = false;
  let prOpened = false;
  await assert.rejects(
    () =>
      executePrActionJob(
        { actionId: "act_1", projectId: "proj_a", workflowRunId: "run_1" },
        {
          isCloudMode: () => true,
          loadActionAndProject: async () => ({
            action: { ...baseAction, status: "pending_approval" },
            project: projectA,
          }),
          claimApprovedAction: async () => {
            claimedCalled = true;
            return true;
          },
          markActionFailed: async () => {},
          markActionCompleted: async () => {},
          resolveGitHubTokenForProject: async () => "ghs_token",
          openPullRequestForFile: async () => {
            prOpened = true;
            return { prUrl: "https://github.com/acme/site/pull/1", prNumber: 1, branchName: "b" };
          },
          runDurableStep: noopRunDurableStep,
          markWorkflowRun: noopMarkWorkflowRun,
        }
      ),
    (err: unknown) =>
      err instanceof WorkerPolicyError && err.code === "HITL_NOT_APPROVED"
  );
  assert.equal(claimedCalled, false);
  assert.equal(prOpened, false);
});

test("assertSafeActionPaths rejects path traversal and hidden/workflow files", () => {
  assert.doesNotThrow(() =>
    assertSafeActionPaths({ filePath: "content/compare/parrotrank-vs-x.mdx" })
  );
  assert.doesNotThrow(() =>
    assertSafeActionPaths({ targetPath: "public/llms.txt" })
  );

  for (const badPath of [
    "../secret.md",
    ".github/workflows/deploy.yml",
    ".env",
    "/etc/passwd",
    "content/script.ts",
    "content/foo?bar=1.md",
  ]) {
    assert.throws(
      () => assertSafeActionPaths({ targetPath: badPath }),
      (err: unknown) =>
        err instanceof WorkerPolicyError && err.code === "INVALID_TARGET_PATH"
    );
    assert.throws(
      () => assertSafeActionPaths({ filePath: badPath }),
      (err: unknown) =>
        err instanceof WorkerPolicyError && err.code === "INVALID_FILE_PATH"
    );
  }
});

test("cloud mode blocks global GITHUB_TOKEN fallback and scopes GitHub App installation tokens to single repositoryName", async () => {
  const envWithGlobalPat = {
    GITHUB_TOKEN: "ghp_global_dangerous_pat_token",
    GITHUB_APP_ID: "99999",
    GITHUB_APP_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\nfake\n-----END PRIVATE KEY-----",
  };

  // Cloud mode WITHOUT project.githubInstallationId: MUST NOT fall back to GITHUB_TOKEN
  const cloudNoInstallToken = await resolveGitHubTokenForProject(
    { githubInstallationId: null, githubRepo: "tenant/repo" },
    {
      isCloudMode: () => true,
      env: envWithGlobalPat,
      getGitHubInstallationToken: async () => {
        throw new Error("should not be called");
      },
    }
  );
  assert.equal(cloudNoInstallToken, null);

  // Cloud mode WITH project.githubInstallationId: MUST pass repositoryName for single-repo scoping
  let capturedRepoName: string | undefined;
  let capturedInstallationId: string | undefined;
  const cloudAppToken = await resolveGitHubTokenForProject(
    { githubInstallationId: "424242", githubRepo: "tenant/docs-site" },
    {
      isCloudMode: () => true,
      env: envWithGlobalPat,
      getGitHubInstallationToken: async (cfg) => {
        capturedRepoName = cfg.repositoryName;
        capturedInstallationId = cfg.installationId;
        return "ghs_scoped_installation_token";
      },
    }
  );
  assert.equal(cloudAppToken, "ghs_scoped_installation_token");
  assert.equal(capturedInstallationId, "424242");
  assert.equal(capturedRepoName, "tenant/docs-site");

  // Self-hosted mode WITHOUT GitHub App installation: MAY fall back to GITHUB_TOKEN
  const selfHostedToken = await resolveGitHubTokenForProject(
    { githubInstallationId: null, githubRepo: "owner/self-hosted-site" },
    {
      isCloudMode: () => false,
      env: { GITHUB_TOKEN: "ghp_self_hosted_pat" },
    }
  );
  assert.equal(selfHostedToken, "ghp_self_hosted_pat");
});

test("executePrActionJob end-to-end blocks unsafe targetPath, respects cloud no-PAT policy, and sanitizes PR errors", async () => {
  const validAction: ActionApprovalRecord = {
    id: "12345678-aaaa-bbbb-cccc-1234567890ab",
    projectId: "proj_1",
    status: "approved",
    approvedBy: "user_human_42",
    title: "Add comparison page",
    summary: "Compare Brand vs Competitor",
    payload: {
      filePath: "content/compare/brand-vs-comp.mdx",
      markdownContent: "# Brand vs Comp\nContent",
    },
  };
  const project: ProjectGitHubRecord = {
    id: "proj_1",
    workspaceId: "ws_1",
    githubRepo: "acme/docs",
    githubInstallationId: null,
    githubDefaultBranch: "main",
  };

  // A. Unsafe targetPath on approved action aborts cleanly before PR
  let prCalled = false;
  let markedFailedMsg = "";
  await assert.rejects(
    () =>
      executePrActionJob(
        { actionId: validAction.id, projectId: project.id, workflowRunId: "run_1" },
        {
          isCloudMode: () => true,
          loadActionAndProject: async () => ({
            action: {
              ...validAction,
              payload: {
                ...validAction.payload,
                targetPath: "../../.github/workflows/evil.yml",
              },
            },
            project,
          }),
          claimApprovedAction: async () => true,
          markActionFailed: async (_a, _p, _pl, msg) => {
            markedFailedMsg = msg;
          },
          markActionCompleted: async () => {},
          resolveGitHubTokenForProject: async () => "ghs_token",
          openPullRequestForFile: async () => {
            prCalled = true;
            return { prUrl: "https://github.com/acme/docs/pull/1", prNumber: 1, branchName: "b" };
          },
          runDurableStep: noopRunDurableStep,
          markWorkflowRun: noopMarkWorkflowRun,
        }
      ),
    (err: unknown) =>
      err instanceof WorkerPolicyError && err.code === "INVALID_TARGET_PATH"
  );
  assert.equal(prCalled, false);
  assert.match(markedFailedMsg, /targetPath/i);

  // B. Cloud mode without GitHub App installation completes as exportReady (never opens PR with global PAT)
  let completedPayload: Record<string, unknown> | undefined;
  const exportRes = await executePrActionJob(
    { actionId: validAction.id, projectId: project.id, workflowRunId: "run_2" },
    {
      isCloudMode: () => true,
      loadActionAndProject: async () => ({ action: validAction, project }),
      claimApprovedAction: async () => true,
      markActionFailed: async () => {},
      markActionCompleted: async (_a, _p, values) => {
        completedPayload = values.payload;
      },
      resolveGitHubTokenForProject: (p) =>
        resolveGitHubTokenForProject(p, {
          isCloudMode: () => true,
          env: { GITHUB_TOKEN: "ghp_should_never_be_used_in_cloud" },
        }),
      openPullRequestForFile: async () => {
        prCalled = true;
        return { prUrl: "https://github.com/acme/docs/pull/1", prNumber: 1, branchName: "b" };
      },
      runDurableStep: noopRunDurableStep,
      markWorkflowRun: noopMarkWorkflowRun,
    }
  );
  assert.equal(prCalled, false);
  assert.equal(exportRes.exportReady, true);
  assert.equal(completedPayload?.exportReady, true);

  // C. Upstream GitHub PR failure is sanitized before saving to actionQueue & workflowRuns
  let sanitizedActionError = "";
  let sanitizedWorkflowError = "";
  await assert.rejects(() =>
    executePrActionJob(
      { actionId: validAction.id, projectId: project.id, workflowRunId: "run_3" },
      {
        isCloudMode: () => true,
        loadActionAndProject: async () => ({
          action: validAction,
          project: { ...project, githubInstallationId: "777" },
        }),
        claimApprovedAction: async () => true,
        markActionFailed: async (_a, _p, _pl, msg) => {
          sanitizedActionError = msg;
        },
        markActionCompleted: async () => {},
        resolveGitHubTokenForProject: async () => "ghs_secret_install_token_123456",
        openPullRequestForFile: async () => {
          throw new Error(
            "GitHub 403 failed using Bearer ghs_secret_install_token_123456"
          );
        },
        runDurableStep: noopRunDurableStep,
        markWorkflowRun: async (_id, _status, extra) => {
          if (extra?.errorMessage) sanitizedWorkflowError = extra.errorMessage;
        },
      }
    )
  );
  assert.equal(sanitizedActionError.includes("ghs_secret_install_token"), false);
  assert.equal(sanitizedWorkflowError.includes("ghs_secret_install_token"), false);
  assert.equal(sanitizedActionError.includes("[redacted"), true);
});

// ============================================================================
// 6. Sanitized persisted errors in durable.ts & PR catch block
// ============================================================================

test("durable.ts sanitizes secret tokens and raw HTML errors before writing to Postgres", async () => {
  let savedStepLogs: Record<string, unknown> | undefined;
  let savedRunError: string | undefined;

  const mockDb = {
    insert: () => ({
      values: () => ({
        returning: async () => [{ id: "step_1" }],
      }),
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => {
        if ("logs" in values) {
          savedStepLogs = values.logs as Record<string, unknown>;
        }
        if ("errorMessage" in values) {
          savedRunError = values.errorMessage as string;
        }
        return {
          where: async () => [],
        };
      },
    }),
  } as unknown as ParrotRankDb;

  await assert.rejects(() =>
    runDurableStep(
      "run_1",
      "probe_openai",
      async () => {
        throw new Error(
          "OpenAI 401 failed with Authorization: Bearer sk-proj-supersecret1234567890"
        );
      },
      mockDb
    )
  );

  assert.ok(savedStepLogs && typeof savedStepLogs.error === "string");
  assert.equal(savedStepLogs.error.includes("sk-proj-supersecret"), false);
  assert.equal(savedStepLogs.error.includes("[redacted"), true);

  await markWorkflowRun(
    "run_1",
    "failed",
    {
      errorMessage:
        "<!DOCTYPE html><html><body>502 Bad Gateway x-api-key=sk-ant-leak999999</body></html>",
    },
    mockDb
  );

  assert.ok(savedRunError);
  assert.equal(savedRunError.includes("sk-ant-leak"), false);
  assert.equal(savedRunError.includes("<html>"), false);
});

// ============================================================================
// 7. Nightly DB Hygiene Pruning (`maintenance.prune`)
// ============================================================================

test("runMaintenancePrune deletes from public_scans, bot_events, oauth_tokens, and verifications", async () => {
  const deletedTables: unknown[] = [];
  const rowCounts = [12, 340, 7, 19];

  const mockDb = {
    delete: (table: unknown) => {
      const idx = deletedTables.length;
      deletedTables.push(table);
      return {
        where: async () => ({ rowCount: rowCounts[idx] ?? 0 }),
      };
    },
  } as unknown as ParrotRankDb;

  const summary = await runMaintenancePrune({
    now: new Date("2026-12-04T02:30:00Z"),
    db: mockDb,
  });

  assert.equal(deletedTables.length, 4);
  assert.deepEqual(summary, {
    publicScansDeleted: 12,
    botEventsDeleted: 340,
    oauthTokensDeleted: 7,
    verificationsDeleted: 19,
  });
});

test("audit.technical resolves Firecrawl cleanly, meters platform fallback spend, and never fails when capped", async () => {
  const spendEvents: RecordAiSpendEventInput[] = [];
  const passedFirecrawlKeys: Array<string | null | undefined> = [];

  const result = await executeAuditTechnicalJob(
    { trigger: "cron" },
    {
      isCloudMode: () => true,
      loadProjects: async () => [
        {
          id: "p_platform_spa",
          workspaceId: "ws_platform",
          slug: "platform-spa",
          domain: "spa.example.com",
          brandName: "SPA",
        },
        {
          id: "p_platform_ssr",
          workspaceId: "ws_platform",
          slug: "platform-ssr",
          domain: "ssr.example.com",
          brandName: "SSR",
        },
        {
          id: "p_byok_spa",
          workspaceId: "ws_byok",
          slug: "byok-spa",
          domain: "byok.example.com",
          brandName: "BYOK",
        },
        {
          id: "p_capped",
          workspaceId: "ws_capped",
          slug: "capped-site",
          domain: "capped.example.com",
          brandName: "Capped",
        },
      ],
      assertCloudEntitlement: async () =>
        makeEntitlement({ planTier: "growth", status: "active" }),
      assertSpendWithinCap: async (wsId) =>
        wsId === "ws_capped"
          ? makeSpendCap({
              allowed: false,
              code: "WORKSPACE_SPEND_CAP_EXCEEDED",
              workspaceSpend24hMicrocents: 250_000,
              workspaceCapMicrocents: 200_000,
            })
          : makeSpendCap(),
      resolveProviderKeyWithMeta: async (wsId, provider, options) => {
        assert.equal(provider, "firecrawl");
        if (wsId === "ws_byok") {
          return { apiKey: "fc-byok", source: "byok" };
        }
        if (options?.spendCap && !options.spendCap.allowed) {
          return {
            apiKey: null,
            source: "denied",
            deniedCode: "SPEND_CAP_REACHED",
          };
        }
        return { apiKey: "fc-platform", source: "platform" };
      },
      recordAiSpendEvent: async (evt) => {
        spendEvents.push(evt);
      },
      runTechnicalAeoAudit: async ({ domain, firecrawlApiKey }) => {
        passedFirecrawlKeys.push(firecrawlApiKey);
        return {
          domain,
          score: 85,
          checks: [],
          suggestedPatches: [],
          discoveredJsonLdTypes: [],
          blockedAiBots: [],
          usedFirecrawl: domain !== "ssr.example.com" && Boolean(firecrawlApiKey),
        };
      },
      saveAuditAndPatches: async () => {},
      runDurableStep: noopRunDurableStep,
      markWorkflowRun: noopMarkWorkflowRun,
    }
  );

  assert.equal(result.projectsAudited, 4);
  assert.deepEqual(passedFirecrawlKeys, [
    "fc-platform",
    "fc-platform",
    "fc-byok",
    undefined,
  ]);
  assert.deepEqual(spendEvents, [
    {
      workspaceId: "ws_platform",
      projectId: "p_platform_spa",
      provider: "firecrawl",
      operation: "technical_audit_fallback",
      costMicrocents: FIRECRAWL_SCRAPE_COST_MICROCENTS,
    },
  ]);
});
