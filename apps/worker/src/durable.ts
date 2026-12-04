import { sanitizeUpstreamError } from "@parrotrank/core";
import {
  eq,
  getDb,
  workflowRuns,
  workflowSteps,
  type ParrotRankDb,
} from "@parrotrank/db";

export async function runDurableStep<T>(
  workflowRunId: string | undefined,
  stepName: string,
  fn: () => Promise<T>,
  dbOverride?: ParrotRankDb
): Promise<T> {
  if (!workflowRunId) {
    return fn();
  }

  const db = dbOverride ?? getDb();
  const [step] = await db
    .insert(workflowSteps)
    .values({
      workflowRunId,
      stepName,
      status: "running",
      startedAt: new Date(),
    })
    .returning();

  try {
    const result = await fn();
    if (step) {
      await db
        .update(workflowSteps)
        .set({
          status: "completed",
          finishedAt: new Date(),
          logs: { ok: true },
        })
        .where(eq(workflowSteps.id, step.id));
    }
    return result;
  } catch (err) {
    if (step) {
      await db
        .update(workflowSteps)
        .set({
          status: "failed",
          finishedAt: new Date(),
          logs: {
            error: sanitizeUpstreamError(err, "Workflow step failed."),
          },
        })
        .where(eq(workflowSteps.id, step.id));
    }
    throw err;
  }
}

export async function markWorkflowRun(
  workflowRunId: string | undefined,
  status: "running" | "waiting_approval" | "completed" | "failed",
  extra?: { outputPayload?: Record<string, unknown>; errorMessage?: string },
  dbOverride?: ParrotRankDb
): Promise<void> {
  if (!workflowRunId) return;
  const db = dbOverride ?? getDb();
  const sanitizedError = extra?.errorMessage
    ? sanitizeUpstreamError(extra.errorMessage, "Workflow execution failed.")
    : undefined;
  await db
    .update(workflowRuns)
    .set({
      status,
      ...(status === "running" ? { startedAt: new Date() } : {}),
      ...(status === "completed" || status === "failed"
        ? { finishedAt: new Date() }
        : {}),
      ...(extra?.outputPayload ? { outputPayload: extra.outputPayload } : {}),
      ...(sanitizedError ? { errorMessage: sanitizedError } : {}),
    })
    .where(eq(workflowRuns.id, workflowRunId));
}
