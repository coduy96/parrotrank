import type { ParrotRankCredentialsData } from "../../credentials/ParrotRankApi.credentials.js";
import {
  createFetchTimeoutSignal,
  encodeProjectId,
  normalizeParrotRankBaseUrl,
} from "../../utils.js";

export interface N8nExecuteContextLike {
  getInputData(): Array<{ json: Record<string, unknown> }>;
  getNodeParameter(name: string, index: number, fallback?: unknown): unknown;
  getCredentials(name: string): Promise<ParrotRankCredentialsData>;
}

export class ParrotRank {
  description = {
    displayName: "ParrotRank",
    name: "parrotRank",
    group: ["transform"],
    version: 1,
    subtitle: '={{$parameter["resource"] + ": " + $parameter["operation"]}}',
    description:
      "Track ChatGPT/Perplexity/Claude citations, fetch off-site citation gaps, and queue AEO comparison drafts",
    defaults: { name: "ParrotRank" },
    inputs: ["main"],
    outputs: ["main"],
    credentials: [{ name: "parrotRankApi", required: true }],
    properties: [
      {
        displayName: "Resource",
        name: "resource",
        type: "options",
        noDataExpression: true,
        options: [
          { name: "Visibility", value: "visibility" },
          { name: "Citation Radar", value: "citations" },
          { name: "Technical Audit", value: "audit" },
          { name: "Content & Queue", value: "content" },
        ],
        default: "visibility",
      },
      {
        displayName: "Operation",
        name: "operation",
        type: "options",
        noDataExpression: true,
        options: [
          { name: "Get Visibility Summary", value: "summary" },
          { name: "Queue Visibility Sweep", value: "sweep" },
          { name: "Get Off-Site Citation Gaps", value: "gaps" },
          { name: "Queue Technical AEO Audit", value: "auditRun" },
          { name: "Generate Comparison Page Draft", value: "generatePage" },
          { name: "List Approval Queue", value: "listActions" },
        ],
        default: "summary",
      },
      {
        displayName: "Project ID",
        name: "projectId",
        type: "string",
        required: true,
        default: "",
      },
      {
        displayName: "Lookback Days",
        name: "days",
        type: "number",
        default: 30,
      },
      {
        displayName: "Source Type Filter",
        name: "sourceType",
        type: "string",
        default: "",
        description: "Optional: reddit, github, x, linkedin, review_site",
      },
      {
        displayName: "Min Opportunity Score",
        name: "minScore",
        type: "number",
        default: 65,
      },
      {
        displayName: "Competitor Name",
        name: "competitorName",
        type: "string",
        default: "",
      },
      {
        displayName: "Page Type",
        name: "pageType",
        type: "options",
        options: [
          { name: "Comparison (vs)", value: "comparison" },
          { name: "Alternative", value: "alternative" },
        ],
        default: "comparison",
      },
    ],
  };

  async execute(
    this: N8nExecuteContextLike
  ): Promise<Array<Array<{ json: Record<string, unknown> }>>> {
    const items = this.getInputData();
    const creds = await this.getCredentials("parrotRankApi");
    const baseUrl = normalizeParrotRankBaseUrl(creds.baseUrl);
    const returnItems: Array<{ json: Record<string, unknown> }> = [];

    for (let i = 0; i < items.length; i += 1) {
      const operation = String(this.getNodeParameter("operation", i));
      const encodedProjectId = encodeProjectId(
        this.getNodeParameter("projectId", i)
      );
      const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${creds.apiKey}`,
      };

      let url = `${baseUrl}/v1/projects/${encodedProjectId}/visibility?days=30`;
      let method = "GET";
      let body: string | undefined;

      if (operation === "summary") {
        const rawDays = Number(this.getNodeParameter("days", i, 30) ?? 30);
        const days = Number.isFinite(rawDays)
          ? Math.max(1, Math.min(365, Math.floor(rawDays)))
          : 30;
        url = `${baseUrl}/v1/projects/${encodedProjectId}/visibility?days=${encodeURIComponent(
          String(days)
        )}`;
      } else if (operation === "sweep") {
        url = `${baseUrl}/v1/projects/${encodedProjectId}/jobs/sweep`;
        method = "POST";
      } else if (operation === "gaps") {
        const qs = new URLSearchParams();
        const src = String(this.getNodeParameter("sourceType", i, "") ?? "");
        const rawMinScore = Number(
          this.getNodeParameter("minScore", i, 65) ?? 65
        );
        const minScore = Number.isFinite(rawMinScore) ? rawMinScore : 65;
        if (src) qs.set("sourceType", src);
        qs.set("minScore", String(minScore));
        url = `${baseUrl}/v1/projects/${encodedProjectId}/citations?${qs.toString()}`;
      } else if (operation === "auditRun") {
        url = `${baseUrl}/v1/projects/${encodedProjectId}/jobs/audit`;
        method = "POST";
      } else if (operation === "generatePage") {
        url = `${baseUrl}/v1/projects/${encodedProjectId}/jobs/comparison`;
        method = "POST";
        body = JSON.stringify({
          competitorName: String(this.getNodeParameter("competitorName", i, "")),
          pageType: String(this.getNodeParameter("pageType", i, "comparison")),
        });
      } else if (operation === "listActions") {
        url = `${baseUrl}/v1/projects/${encodedProjectId}/actions?status=pending_approval`;
      }

      const res = await fetch(url, {
        method,
        headers,
        body,
        signal: createFetchTimeoutSignal(15_000),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(
          `ParrotRank API error (${res.status}): ${JSON.stringify(data)}`
        );
      }
      returnItems.push({ json: data });
    }

    return [returnItems];
  }
}
