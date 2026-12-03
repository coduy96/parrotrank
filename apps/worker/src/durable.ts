import { eq, getDb, workflowRuns, workflowSteps } from "@parrotrank/db";

export async function runDurableStep<T>(
  workflowRunId: string | undefined,
  stepName: string,
  fn: () => Promise<T>
): Promise<T> {
  if (!workflowRunId) {
    return fn();
  }

  const db = getDb();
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
            error: err instanceof Error ? err.message : String(err),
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
  extra?: { outputPayload?: Record<string, unknown>; errorMessage?: string }
): Promise<void> {
  if (!workflowRunId) return;
  const db = getDb();
  await db
    .update(workflowRuns)
    .set({
      status,
      ...(status === "running" ? { startedAt: new Date() } : {}),
      ...(status === "completed" || status === "failed"
        ? { finishedAt: new Date() }
        : {}),
      ...(extra?.outputPayload ? { outputPayload: extra.outputPayload } : {}),
      ...(extra?.errorMessage ? { errorMessage: extra.errorMessage } : {}),
    })
    .where(eq(workflowRuns.id, workflowRunId));
}
