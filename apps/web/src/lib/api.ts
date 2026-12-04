import { API_URL } from "./auth-client";

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  role: string;
  billing: {
    planTier: string;
    status: string;
    burstCreditsBalance: number;
  };
}

export interface ProjectRecord {
  id: string;
  workspaceId: string;
  name: string;
  slug: string;
  domain: string;
  brandName: string;
  brandAliases: string[];
  competitors: Array<{ name: string; domain: string }>;
  githubRepo: string | null;
  llmsTxtContent: string | null;
  edgeIngestToken: string;
  createdAt: string;
}

export interface TrackedPromptRecord {
  id: string;
  projectId: string;
  promptText: string;
  intentTag: string;
  engines: string[];
  cadence: string;
  isActive: boolean;
  createdAt: string;
}

export interface TechnicalCheckEntry {
  key: string;
  label: string;
  passed: boolean;
  severity: "critical" | "warning" | "info";
  details: string;
}

export interface SuggestedPatch {
  filePath: string;
  description: string;
  unifiedDiff: string;
}

export interface TechnicalAuditRecord {
  id: string;
  projectId: string;
  score: number;
  checks: TechnicalCheckEntry[];
  suggestedPatches: SuggestedPatch[];
  createdAt: string;
}

export interface CitationSourceRecord {
  id: string;
  projectId: string;
  url: string;
  domain: string;
  sourceType: string;
  pageTitle: string | null;
  snippet: string | null;
  citesBrand: boolean;
  citesCompetitors: string[];
  opportunityScore: number;
  status: "open" | "in_progress" | "done" | "ignored";
  lastSeenAt: string;
}

export interface BotEventRecord {
  id: string;
  eventType: string;
  botOrSource: string;
  path: string;
  statusCode: number | null;
  createdAt: string;
}

export interface VisibilityAnalyticsResponse {
  days: number;
  summary: {
    totalChecks: number;
    mentionRate: number;
    citationRate: number;
    avgRank: number | null;
    sentimentBreakdown: {
      positive: number;
      neutral: number;
      negative: number;
    };
  };
  dailyTrend: Array<{
    date: string;
    checks: number;
    mentionRate: number;
    citationRate: number;
  }>;
  byEngine: Array<{
    engine: string;
    checks: number;
    mentionRate: number;
    citationRate: number;
    avgLatencyMs: number;
  }>;
  competitorShare: Array<{
    name: string;
    mentions: number;
    shareRate: number;
  }>;
  recentChecks: Array<{
    id: string;
    promptId: string;
    promptText: string | null;
    engine: string;
    modelUsed: string;
    rawAnswer: string;
    brandMentioned: boolean;
    brandCited: boolean;
    mentionRank: number | null;
    sentiment: string;
    competitorsMentioned: string[];
    latencyMs: number;
    checkedAt: string;
  }>;
}

export interface CitationsRadarResponse {
  total: number;
  openHighPriority: number;
  countsBySource: Record<string, number>;
  citations: CitationSourceRecord[];
}

export interface ActionQueueRecord {
  id: string;
  projectId: string;
  workflowRunId: string | null;
  actionType: string;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  status:
    | "pending_approval"
    | "approved"
    | "executing"
    | "completed"
    | "rejected"
    | "failed";
  githubPrUrl: string | null;
  createdAt: string;
}

export interface BrandMemoryRecord {
  id: string;
  projectId: string;
  category:
    | "voice"
    | "positioning"
    | "proof_points"
    | "winning_format"
    | "do_not_say";
  key: string;
  content: string;
  source: string;
  updatedAt: string;
}

export interface ProjectDetailResponse {
  project: ProjectRecord;
  prompts: TrackedPromptRecord[];
  latestAudit: TechnicalAuditRecord | null;
  recentBotEvents: BotEventRecord[];
  pendingActions: ActionQueueRecord[];
}

export interface ProviderStatus {
  key: string;
  label: string;
  description: string;
  engines: string[];
  configured: boolean;
  source: "workspace" | "env" | "none";
  keyPreview: string | null;
  docsUrl: string;
}

export interface ApiKeySummary {
  id: string;
  name: string | null;
  start: string | null;
  enabled: boolean | null;
  createdAt: string;
}

const DEFAULT_API_TIMEOUT_MS = 30_000;

export interface ApiFetchOptions extends RequestInit {
  timeoutMs?: number;
}

export async function apiFetch<T>(
  path: string,
  init?: ApiFetchOptions
): Promise<T> {
  const { timeoutMs = DEFAULT_API_TIMEOUT_MS, signal: externalSignal, headers: rawHeaders, ...rest } = init ?? {};

  const headers = new Headers(rawHeaders);
  // Only attach JSON Content-Type when sending a non-FormData body so GET/HEAD
  // requests avoid unnecessary cross-origin CORS preflight OPTIONS round-trips.
  const hasBody = rest.body !== undefined && rest.body !== null;
  const isFormData = typeof FormData !== "undefined" && rest.body instanceof FormData;
  if (hasBody && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...rest,
      credentials: "include",
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new Error("Request timed out. Please try again.");
    }
    throw err;
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(
      typeof body?.error === "string"
        ? body.error
        : `API Error ${res.status}`
    );
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}
