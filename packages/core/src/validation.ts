import { z } from "zod";
import { AI_ENGINES, PROVIDER_KEYS } from "./providers.js";
import { isPublicHostname } from "./security/safe-fetch.js";
import { isSafeRepoFilePath } from "./security/url-safety.js";

export const publicDomainSchema = z
  .string()
  .trim()
  .min(3)
  .max(255)
  .transform((v) =>
    v
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "")
      .toLowerCase()
  )
  .refine((v) => isPublicHostname(v), {
    message:
      "Domain must be a valid public hostname (no IP addresses, ports, localhost, or internal hosts).",
  });

export const githubRepoSchema = z
  .string()
  .trim()
  .regex(
    /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/,
    "GitHub repository must be in owner/repo format."
  )
  .refine(
    (v) => {
      const [owner, repo] = v.split("/");
      return (
        Boolean(owner) &&
        Boolean(repo) &&
        owner !== "." &&
        owner !== ".." &&
        repo !== "." &&
        repo !== ".."
      );
    },
    { message: "GitHub repository owner and name must be valid identifiers." }
  );

export const safeRepoFilePathSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((v) => isSafeRepoFilePath(v), {
    message:
      "Target path must be a safe repo-relative content file (.md, .mdx, .txt, .json, .jsonld) without '..' or hidden directories.",
  });

export const competitorSchema = z.object({
  name: z.string().trim().min(1).max(120),
  domain: publicDomainSchema,
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must be lowercase alphanumeric with hyphens"
    )
    .min(2)
    .max(64)
    .optional(),
  domain: publicDomainSchema,
  brandName: z.string().trim().min(1).max(120),
  brandAliases: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  competitors: z.array(competitorSchema).max(20).default([]),
  githubRepo: githubRepoSchema.optional(),
});

export const createPromptSchema = z.object({
  promptText: z.string().trim().min(4).max(500),
  intentTag: z
    .enum(["commercial", "comparison", "informational"])
    .default("commercial"),
  engines: z
    .array(z.enum(AI_ENGINES))
    .min(1)
    .max(4)
    .transform((arr) => Array.from(new Set(arr)))
    .pipe(z.array(z.enum(AI_ENGINES)).min(1).max(4))
    .default(["chatgpt", "perplexity"]),
  cadence: z.enum(["daily", "weekly"]).default("daily"),
});

export const upsertSecretSchema = z.object({
  provider: z.enum(PROVIDER_KEYS),
  apiKey: z.string().trim().min(4).max(1000),
});

export const upsertMemorySchema = z.object({
  category: z.enum([
    "voice",
    "positioning",
    "proof_points",
    "winning_format",
    "do_not_say",
  ]),
  key: z.string().trim().min(1).max(120),
  content: z.string().trim().min(1).max(2000),
  source: z.enum(["manual", "learned_from_edit", "agent"]).default("manual"),
});

export const createComparisonRequestSchema = z.object({
  competitorName: z.string().trim().min(1).max(120),
  competitorDomain: publicDomainSchema.optional(),
  pageType: z.enum(["comparison", "alternative"]).default("comparison"),
  targetPath: safeRepoFilePathSchema.optional(),
});

export const ingestBotEventSchema = z.object({
  projectSlug: z.string().trim().min(2).max(64),
  eventType: z.enum(["bot_crawl", "ai_referral"]),
  botOrSource: z.string().trim().min(1).max(100),
  path: z.string().trim().min(1).max(1024),
  statusCode: z.number().int().min(100).max(599).optional(),
  userAgent: z.string().max(1000).optional(),
});

export const WORKFLOW_QUEUES = {
  VISIBILITY_SWEEP: "visibility.sweep",
  VISIBILITY_PROBE: "visibility.probe",
  CITATIONS_ANALYZE: "citations.analyze",
  AUDIT_TECHNICAL: "audit.technical",
  CONTENT_COMPARISON: "content.comparison",
  ACTION_EXECUTE_PR: "action.execute_pr",
  LLMS_SYNC: "llms.sync",
} as const;

export type WorkflowQueueName =
  (typeof WORKFLOW_QUEUES)[keyof typeof WORKFLOW_QUEUES];

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}
