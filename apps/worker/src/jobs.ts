import type { PgBoss } from "pg-boss";
import {
  calculateOpportunityScore,
  classifyCitationSource,
  generateComparisonPage,
  getAdaptersForEngine,
  getGitHubInstallationToken,
  openPullRequestForFile,
  runTechnicalAeoAudit,
  WORKFLOW_QUEUES,
  type AiEngine,
  type ProbeCitation,
} from "@parrotrank/core";
import {
  actionQueue,
  and,
  brandMemory,
  citationSources,
  desc,
  eq,
  getDb,
  projects,
  technicalAudits,
  trackedPrompts,
  visibilityChecks,
} from "@parrotrank/db";
import { markWorkflowRun, runDurableStep } from "./durable.js";
import { resolveProviderKey } from "./secrets.js";

interface SweepJobPayload {
  workflowRunId?: string;
  projectId?: string;
}

interface ProbeJobPayload {
  workflowRunId?: string;
  projectId: string;
  promptId: string;
  engine: AiEngine;
}

interface CitationsAnalyzePayload {
  workflowRunId?: string;
  visibilityCheckId: string;
  projectId: string;
  citations: ProbeCitation[];
  brandCited: boolean;
  competitorsMentioned: string[];
}

interface AuditTechnicalPayload {
  workflowRunId?: string;
  projectId: string;
}

interface ComparisonJobPayload {
  workflowRunId?: string;
  projectId: string;
  competitorName: string;
  competitorDomain?: string;
  pageType: "comparison" | "alternative";
  targetPath?: string;
}

interface ExecutePrJobPayload {
  workflowRunId?: string;
  actionId: string;
  projectId: string;
}

function extractHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "unknown";
  }
}

function extractContentFromActionPayload(
  payload: Record<string, unknown>
): { filePath: string; fileContent: string } | null {
  const filePath =
    typeof payload.filePath === "string" ? payload.filePath.trim() : "";
  if (!filePath) return null;

  if (typeof payload.markdownContent === "string" && payload.markdownContent.length > 0) {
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

export async function registerWorkers(boss: PgBoss): Promise<void> {
  for (const queueName of Object.values(WORKFLOW_QUEUES)) {
    await boss.createQueue(queueName);
  }

  // Daily 03:00 UTC multi-LLM visibility sweep across all active projects
  await boss.schedule(
    WORKFLOW_QUEUES.VISIBILITY_SWEEP,
    "0 3 * * *",
    {},
    { tz: "UTC" }
  );

  // Weekly Sunday 04:00 UTC technical AEO audit across all projects
  await boss.schedule(
    WORKFLOW_QUEUES.AUDIT_TECHNICAL,
    "0 4 * * 0",
    {},
    { tz: "UTC" }
  );

  // 1. Visibility Sweep Fan-Out
  await boss.work<SweepJobPayload>(
    WORKFLOW_QUEUES.VISIBILITY_SWEEP,
    async (jobs) => {
      for (const job of jobs) {
        const { workflowRunId, projectId } = job.data ?? {};
        await markWorkflowRun(workflowRunId, "running");

        try {
          const enqueued = await runDurableStep(
            workflowRunId,
            "fan_out_prompts",
            async () => {
              const db = getDb();
              const targetProjects = projectId
                ? await db
                    .select()
                    .from(projects)
                    .where(eq(projects.id, projectId))
                : await db.select().from(projects);

              let probeCount = 0;
              for (const proj of targetProjects) {
                const prompts = await db
                  .select()
                  .from(trackedPrompts)
                  .where(
                    and(
                      eq(trackedPrompts.projectId, proj.id),
                      eq(trackedPrompts.isActive, true)
                    )
                  );

                for (const prompt of prompts) {
                  for (const engine of prompt.engines) {
                    await boss.send(
                      WORKFLOW_QUEUES.VISIBILITY_PROBE,
                      {
                        workflowRunId,
                        projectId: proj.id,
                        promptId: prompt.id,
                        engine: engine as AiEngine,
                      } satisfies ProbeJobPayload,
                      { retryLimit: 3, retryBackoff: true }
                    );
                    probeCount += 1;
                  }
                }
              }
              return probeCount;
            }
          );

          await markWorkflowRun(workflowRunId, "completed", {
            outputPayload: { probesEnqueued: enqueued },
          });
        } catch (err) {
          await markWorkflowRun(workflowRunId, "failed", {
            errorMessage: err instanceof Error ? err.message : String(err),
          });
          throw err;
        }
      }
    }
  );

  // 2. Grounded Multi-LLM Visibility Probe
  await boss.work<ProbeJobPayload>(
    WORKFLOW_QUEUES.VISIBILITY_PROBE,
    async (jobs) => {
      for (const job of jobs) {
        const { workflowRunId, projectId, promptId, engine } = job.data;
        const db = getDb();

        const [[project], [prompt]] = await Promise.all([
          db.select().from(projects).where(eq(projects.id, projectId)).limit(1),
          db
            .select()
            .from(trackedPrompts)
            .where(eq(trackedPrompts.id, promptId))
            .limit(1),
        ]);

        if (!project || !prompt) continue;

        const candidates = getAdaptersForEngine(engine);
        let selectedAdapter = null;
        let selectedApiKey: string | null = null;

        for (const candidate of candidates) {
          const key = await resolveProviderKey(
            project.workspaceId,
            candidate.requiredProvider
          );
          if (key) {
            selectedAdapter = candidate;
            selectedApiKey = key;
            break;
          }
        }

        if (!selectedAdapter || !selectedApiKey) {
          console.log(
            `[parrotrank/worker] Graceful BYOK skip: no API key configured for engine=${engine} workspace=${project.workspaceId}`
          );
          continue;
        }

        const result = await runDurableStep(
          workflowRunId,
          `probe_${engine}`,
          async () =>
            selectedAdapter.probe({
              prompt: prompt.promptText,
              brandName: project.brandName,
              brandDomain: project.domain,
              brandAliases: project.brandAliases,
              competitors: project.competitors,
              apiKey: selectedApiKey,
            })
        );

        const [savedCheck] = await db
          .insert(visibilityChecks)
          .values({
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
          })
          .returning();

        if (savedCheck && result.citations.length > 0) {
          await boss.send(
            WORKFLOW_QUEUES.CITATIONS_ANALYZE,
            {
              workflowRunId,
              visibilityCheckId: savedCheck.id,
              projectId: project.id,
              citations: result.citations,
              brandCited: result.brandCited,
              competitorsMentioned: result.competitorsMentioned,
            } satisfies CitationsAnalyzePayload,
            { retryLimit: 2, retryBackoff: true }
          );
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
        const { workflowRunId, projectId } = job.data ?? {};
        await markWorkflowRun(workflowRunId, "running");

        try {
          const db = getDb();
          const targetProjects = projectId
            ? await db
                .select()
                .from(projects)
                .where(eq(projects.id, projectId))
            : await db.select().from(projects);

          let audited = 0;
          let latestScore = 0;

          for (const proj of targetProjects) {
            const report = await runDurableStep(
              workflowRunId,
              `audit_${proj.slug}`,
              () =>
                runTechnicalAeoAudit({
                  domain: proj.domain,
                  brandName: proj.brandName,
                })
            );

            await db.insert(technicalAudits).values({
              projectId: proj.id,
              score: report.score,
              checks: report.checks,
              suggestedPatches: report.suggestedPatches,
            });

            for (const patch of report.suggestedPatches) {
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

            audited += 1;
            latestScore = report.score;
          }

          await markWorkflowRun(workflowRunId, "completed", {
            outputPayload: { projectsAudited: audited, score: latestScore },
          });
        } catch (err) {
          await markWorkflowRun(workflowRunId, "failed", {
            errorMessage: err instanceof Error ? err.message : String(err),
          });
          throw err;
        }
      }
    }
  );

  // 5. AEO Comparison / Alternative Page Generator (pauses at waiting_approval)
  await boss.work<ComparisonJobPayload>(
    WORKFLOW_QUEUES.CONTENT_COMPARISON,
    async (jobs) => {
      for (const job of jobs) {
        const {
          workflowRunId,
          projectId,
          competitorName,
          competitorDomain,
          pageType,
          targetPath,
        } = job.data;

        await markWorkflowRun(workflowRunId, "running");

        try {
          const db = getDb();
          const [project] = await db
            .select()
            .from(projects)
            .where(eq(projects.id, projectId))
            .limit(1);
          if (!project) throw new Error("Project not found");

          const [memories, topCitations, anthropicKey, openaiKey] =
            await Promise.all([
              db
                .select()
                .from(brandMemory)
                .where(eq(brandMemory.projectId, projectId)),
              db
                .select()
                .from(citationSources)
                .where(eq(citationSources.projectId, projectId))
                .orderBy(desc(citationSources.opportunityScore))
                .limit(6),
              resolveProviderKey(project.workspaceId, "anthropic"),
              resolveProviderKey(project.workspaceId, "openai"),
            ]);

          const llmProvider = anthropicKey
            ? ({ provider: "anthropic", apiKey: anthropicKey } as const)
            : openaiKey
            ? ({ provider: "openai", apiKey: openaiKey } as const)
            : null;

          const generated = await runDurableStep(
            workflowRunId,
            "generate_comparison_mdx",
            () =>
              generateComparisonPage({
                brandName: project.brandName,
                brandDomain: project.domain,
                competitorName,
                competitorDomain,
                pageType,
                targetPath,
                memories: memories.map((m) => ({
                  category: m.category,
                  key: m.key,
                  content: m.content,
                })),
                topCitations: topCitations.map((c) => ({
                  url: c.url,
                  sourceType: c.sourceType,
                  pageTitle: c.pageTitle,
                })),
                llmProvider,
              })
          );

          const [queuedAction] = await db
            .insert(actionQueue)
            .values({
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
            })
            .returning();

          await markWorkflowRun(workflowRunId, "waiting_approval", {
            outputPayload: {
              actionId: queuedAction?.id,
              filePath: generated.filePath,
              generationMode: generated.generationMode,
              modelUsed: generated.modelUsed,
            },
          });
        } catch (err) {
          await markWorkflowRun(workflowRunId, "failed", {
            errorMessage: err instanceof Error ? err.message : String(err),
          });
          throw err;
        }
      }
    }
  );

  // 6. Execute Approved Action -> Open GitHub Pull Request (or mark ready for export)
  await boss.work<ExecutePrJobPayload>(
    WORKFLOW_QUEUES.ACTION_EXECUTE_PR,
    async (jobs) => {
      for (const job of jobs) {
        const { actionId, projectId, workflowRunId } = job.data;
        const db = getDb();

        const [[action], [project]] = await Promise.all([
          db
            .select()
            .from(actionQueue)
            .where(eq(actionQueue.id, actionId))
            .limit(1),
          db.select().from(projects).where(eq(projects.id, projectId)).limit(1),
        ]);

        if (!action || !project) continue;

        await db
          .update(actionQueue)
          .set({ status: "executing" })
          .where(eq(actionQueue.id, actionId));

        try {
          const extracted = extractContentFromActionPayload(action.payload);
          const appId = process.env.GITHUB_APP_ID;
          const privateKey = process.env.GITHUB_APP_PRIVATE_KEY;
          const fallbackPat = process.env.GITHUB_TOKEN;

          let githubToken: string | null = null;
          if (appId && privateKey && project.githubInstallationId) {
            githubToken = await getGitHubInstallationToken({
              appId,
              privateKeyPem: privateKey,
              installationId: project.githubInstallationId,
            });
          } else if (fallbackPat) {
            githubToken = fallbackPat;
          }

          if (project.githubRepo && githubToken && extracted) {
            const branchName = `parrotrank/aeo-${action.id.slice(0, 8)}`;
            const prResult = await runDurableStep(
              workflowRunId ?? action.workflowRunId ?? undefined,
              "open_github_pr",
              () =>
                openPullRequestForFile({
                  repoFullName: project.githubRepo!,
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
                  token: githubToken!,
                })
            );

            await db
              .update(actionQueue)
              .set({
                status: "completed",
                githubPrUrl: prResult.prUrl,
                payload: {
                  ...action.payload,
                  prNumber: prResult.prNumber,
                  branchName: prResult.branchName,
                },
              })
              .where(eq(actionQueue.id, actionId));

            await markWorkflowRun(
              workflowRunId ?? action.workflowRunId ?? undefined,
              "completed",
              { outputPayload: { githubPrUrl: prResult.prUrl } }
            );
          } else {
            await db
              .update(actionQueue)
              .set({
                status: "completed",
                payload: {
                  ...action.payload,
                  exportReady: true,
                  executionNote: project.githubRepo
                    ? "Approved & ready for export. Configure GITHUB_APP_ID/GITHUB_APP_PRIVATE_KEY (or GITHUB_TOKEN) to auto-open Pull Requests."
                    : "Approved & ready to copy/download. Link a GitHub repository in the Hosted & GitHub tab to auto-open Pull Requests.",
                },
              })
              .where(eq(actionQueue.id, actionId));

            await markWorkflowRun(
              workflowRunId ?? action.workflowRunId ?? undefined,
              "completed",
              { outputPayload: { exportReady: true } }
            );
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          await db
            .update(actionQueue)
            .set({
              status: "failed",
              payload: { ...action.payload, errorMessage: message },
            })
            .where(eq(actionQueue.id, actionId));
          await markWorkflowRun(
            workflowRunId ?? action.workflowRunId ?? undefined,
            "failed",
            { errorMessage: message }
          );
          throw err;
        }
      }
    }
  );
}
