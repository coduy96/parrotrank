import { PgBoss } from "pg-boss";
import { getDatabaseUrl } from "@parrotrank/db";
import type { WorkflowQueueName } from "@parrotrank/core";

let bossInstance: PgBoss | null = null;

export async function getQueueBoss(): Promise<PgBoss> {
  if (!bossInstance) {
    bossInstance = new PgBoss({
      connectionString: getDatabaseUrl(),
    });
    bossInstance.on("error", (err) => {
      console.error("[parrotrank/api:pg-boss] Queue error:", err);
    });
    await bossInstance.start();
  }
  return bossInstance;
}

export async function enqueueWorkflowJob(
  queue: WorkflowQueueName,
  payload: Record<string, unknown>
): Promise<string | null> {
  try {
    const boss = await getQueueBoss();
    await boss.createQueue(queue);
    const jobId = await boss.send(queue, payload, {
      retryLimit: 3,
      retryBackoff: true,
    });
    return jobId;
  } catch (err) {
    console.warn(
      `[parrotrank/api:pg-boss] Failed to enqueue ${queue} (worker may initialize queues on boot):`,
      err
    );
    return null;
  }
}

export async function stopQueueBoss(): Promise<void> {
  if (bossInstance) {
    await bossInstance.stop();
    bossInstance = null;
  }
}
