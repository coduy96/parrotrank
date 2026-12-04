import type { ParrotRankCredentialsData } from "../../credentials/ParrotRankApi.credentials.js";
import {
  createFetchTimeoutSignal,
  encodeProjectId,
  normalizeParrotRankBaseUrl,
} from "../../utils.js";

export interface N8nPollContextLike {
  getNodeParameter(name: string, fallback?: unknown): unknown;
  getCredentials(name: string): Promise<ParrotRankCredentialsData>;
  getWorkflowStaticData(type: "node"): Record<string, unknown>;
}

export class ParrotRankTrigger {
  description = {
    displayName: "ParrotRank Trigger",
    name: "parrotRankTrigger",
    group: ["trigger"],
    version: 1,
    polling: true,
    description:
      "Triggers workflows when ParrotRank discovers high-score Off-Site Citation Gaps or new Pending Approval Actions",
    defaults: { name: "ParrotRank Trigger" },
    inputs: [],
    outputs: ["main"],
    credentials: [{ name: "parrotRankApi", required: true }],
    properties: [
      {
        displayName: "Event",
        name: "event",
        type: "options",
        options: [
          {
            name: "On High-Score Off-Site Citation Gap",
            value: "citation_gap",
          },
          {
            name: "On Pending Approval Action",
            value: "pending_action",
          },
        ],
        default: "citation_gap",
      },
      {
        displayName: "Project ID",
        name: "projectId",
        type: "string",
        required: true,
        default: "",
      },
      {
        displayName: "Minimum Opportunity Score",
        name: "minScore",
        type: "number",
        default: 70,
      },
    ],
  };

  async poll(
    this: N8nPollContextLike
  ): Promise<Array<Array<{ json: Record<string, unknown> }>> | null> {
    const creds = await this.getCredentials("parrotRankApi");
    const baseUrl = normalizeParrotRankBaseUrl(creds.baseUrl);
    const event = String(this.getNodeParameter("event", "citation_gap"));
    const encodedProjectId = encodeProjectId(
      this.getNodeParameter("projectId", "")
    );
    const staticData = this.getWorkflowStaticData("node");
    const seenIds = new Set<string>(
      Array.isArray(staticData.seenIds) ? (staticData.seenIds as string[]) : []
    );

    const headers = { Authorization: `Bearer ${creds.apiKey}` };
    let records: Array<Record<string, unknown>> = [];

    if (event === "citation_gap") {
      const rawMinScore = Number(this.getNodeParameter("minScore", 70) ?? 70);
      const minScore = Number.isFinite(rawMinScore) ? rawMinScore : 70;
      const qs = new URLSearchParams({
        status: "open",
        minScore: String(minScore),
      });
      const res = await fetch(
        `${baseUrl}/v1/projects/${encodedProjectId}/citations?${qs.toString()}`,
        {
          headers,
          signal: createFetchTimeoutSignal(15_000),
        }
      );
      if (!res.ok) return null;
      const body = (await res.json()) as {
        citations?: Array<Record<string, unknown>>;
      };
      records = body.citations ?? [];
    } else {
      const res = await fetch(
        `${baseUrl}/v1/projects/${encodedProjectId}/actions?status=pending_approval`,
        {
          headers,
          signal: createFetchTimeoutSignal(15_000),
        }
      );
      if (!res.ok) return null;
      const body = (await res.json()) as {
        actions?: Array<Record<string, unknown>>;
      };
      records = body.actions ?? [];
    }

    const fresh = records.filter((r) => {
      const id = String(r.id ?? "");
      return id && !seenIds.has(id);
    });

    for (const item of fresh) {
      seenIds.add(String(item.id));
    }
    staticData.seenIds = Array.from(seenIds).slice(-500);

    if (fresh.length === 0) return null;
    return [fresh.map((json) => ({ json }))];
  }
}
