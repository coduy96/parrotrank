import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { organization, user } from "./auth.js";

export interface CompetitorEntry {
  name: string;
  domain: string;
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

export const workspaceBilling = pgTable(
  "workspace_billing",
  {
    workspaceId: text("workspace_id")
      .primaryKey()
      .references(() => organization.id, { onDelete: "cascade" }),
    polarCustomerId: text("polar_customer_id"),
    polarSubscriptionId: text("polar_subscription_id"),
    planTier: text("plan_tier").notNull().default("self_hosted"),
    billingInterval: text("billing_interval").notNull().default("month"),
    status: text("status").notNull().default("active"),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    monthlyGenerationsUsed: integer("monthly_generations_used")
      .notNull()
      .default(0),
    burstCreditsBalance: integer("burst_credits_balance").notNull().default(0),
    saveOfferRedeemedAt: timestamp("save_offer_redeemed_at", {
      withTimezone: true,
    }),
    lastBillingEventAt: timestamp("last_billing_event_at", {
      withTimezone: true,
    }),
    billingCycleResetAt: timestamp("billing_cycle_reset_at", {
      withTimezone: true,
    }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "workspace_billing_burst_credits_nonneg",
      sql`${t.burstCreditsBalance} >= 0`
    ),
    check(
      "workspace_billing_monthly_generations_nonneg",
      sql`${t.monthlyGenerationsUsed} >= 0`
    ),
  ]
);

export const workspaceSecrets = pgTable(
  "workspace_secrets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    encryptedKey: text("encrypted_key").notNull(),
    iv: text("iv").notNull(),
    keyPreview: text("key_preview").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("workspace_secrets_workspace_provider_uidx").on(
      t.workspaceId,
      t.provider
    ),
  ]
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    domain: text("domain").notNull(),
    brandName: text("brand_name").notNull(),
    brandAliases: text("brand_aliases").array().notNull().default([]),
    competitors: jsonb("competitors")
      .$type<CompetitorEntry[]>()
      .notNull()
      .default([]),
    githubInstallationId: text("github_installation_id"),
    githubRepo: text("github_repo"),
    githubDefaultBranch: text("github_default_branch").default("main"),
    llmsTxtContent: text("llms_txt_content"),
    llmsFullTxtContent: text("llms_full_txt_content"),
    llmsAutoSync: boolean("llms_auto_sync").notNull().default(true),
    edgeIngestToken: text("edge_ingest_token").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("projects_workspace_idx").on(t.workspaceId)]
);

export const trackedPrompts = pgTable(
  "tracked_prompts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    promptText: text("prompt_text").notNull(),
    intentTag: text("intent_tag").notNull().default("commercial"),
    engines: text("engines").array().notNull().default(["chatgpt", "perplexity"]),
    cadence: text("cadence").notNull().default("daily"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("tracked_prompts_project_idx").on(t.projectId)]
);

export const visibilityChecks = pgTable(
  "visibility_checks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    promptId: uuid("prompt_id")
      .notNull()
      .references(() => trackedPrompts.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    engine: text("engine").notNull(),
    modelUsed: text("model_used").notNull(),
    rawAnswer: text("raw_answer").notNull(),
    brandMentioned: boolean("brand_mentioned").notNull().default(false),
    brandCited: boolean("brand_cited").notNull().default(false),
    mentionRank: integer("mention_rank"),
    sentiment: text("sentiment").notNull().default("neutral"),
    competitorsMentioned: jsonb("competitors_mentioned")
      .$type<string[]>()
      .notNull()
      .default([]),
    latencyMs: integer("latency_ms").notNull().default(0),
    costMicrocents: integer("cost_microcents").notNull().default(0),
    checkedAt: timestamp("checked_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("visibility_checks_project_checked_idx").on(t.projectId, t.checkedAt),
    index("visibility_checks_prompt_engine_idx").on(
      t.promptId,
      t.engine,
      t.checkedAt
    ),
  ]
);

export const citationSources = pgTable(
  "citation_sources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    visibilityCheckId: uuid("visibility_check_id")
      .notNull()
      .references(() => visibilityChecks.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    domain: text("domain").notNull(),
    sourceType: text("source_type").notNull(),
    pageTitle: text("page_title"),
    snippet: text("snippet"),
    citesBrand: boolean("cites_brand").notNull().default(false),
    citesCompetitors: text("cites_competitors").array().notNull().default([]),
    opportunityScore: integer("opportunity_score").notNull().default(0),
    status: text("status").notNull().default("open"),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("citation_sources_project_score_idx").on(
      t.projectId,
      t.opportunityScore
    ),
    index("citation_sources_project_type_idx").on(t.projectId, t.sourceType),
  ]
);

export const technicalAudits = pgTable(
  "technical_audits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    score: integer("score").notNull(),
    checks: jsonb("checks").$type<TechnicalCheckEntry[]>().notNull().default([]),
    suggestedPatches: jsonb("suggested_patches")
      .$type<SuggestedPatch[]>()
      .notNull()
      .default([]),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("technical_audits_project_idx").on(t.projectId, t.createdAt)]
);

export const botEvents = pgTable(
  "bot_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    botOrSource: text("bot_or_source").notNull(),
    path: text("path").notNull(),
    statusCode: integer("status_code"),
    userAgentHash: text("user_agent_hash"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("bot_events_project_bot_created_idx").on(
      t.projectId,
      t.botOrSource,
      t.createdAt
    ),
  ]
);

export const brandMemory = pgTable(
  "brand_memory",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    key: text("key").notNull(),
    content: text("content").notNull(),
    source: text("source").notNull().default("manual"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("brand_memory_project_cat_key_uidx").on(
      t.projectId,
      t.category,
      t.key
    ),
  ]
);

export const workflowRuns = pgTable(
  "workflow_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "cascade",
    }),
    workflowType: text("workflow_type").notNull(),
    status: text("status").notNull().default("queued"),
    pgBossJobId: text("pg_boss_job_id"),
    inputPayload: jsonb("input_payload").$type<Record<string, unknown>>(),
    outputPayload: jsonb("output_payload").$type<Record<string, unknown>>(),
    errorMessage: text("error_message"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("workflow_runs_project_status_idx").on(t.projectId, t.status)]
);

export const workflowSteps = pgTable(
  "workflow_steps",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workflowRunId: uuid("workflow_run_id")
      .notNull()
      .references(() => workflowRuns.id, { onDelete: "cascade" }),
    stepName: text("step_name").notNull(),
    status: text("status").notNull().default("pending"),
    logs: jsonb("logs").$type<Record<string, unknown>>(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("workflow_steps_run_idx").on(t.workflowRunId)]
);

export const actionQueue = pgTable(
  "action_queue",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    workflowRunId: uuid("workflow_run_id").references(() => workflowRuns.id, {
      onDelete: "set null",
    }),
    actionType: text("action_type").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: text("status").notNull().default("pending_approval"),
    githubPrUrl: text("github_pr_url"),
    approvedBy: text("approved_by").references(() => user.id, {
      onDelete: "set null",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("action_queue_project_status_idx").on(t.projectId, t.status)]
);

export const publicScans = pgTable(
  "public_scans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    domain: text("domain").notNull(),
    ipHash: text("ip_hash").notNull(),
    resultJson: jsonb("result_json").$type<Record<string, unknown>>().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("public_scans_domain_idx").on(t.domain),
    index("public_scans_ip_created_idx").on(t.ipHash, t.createdAt),
  ]
);

export const billingEvents = pgTable(
  "billing_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    polarEventId: text("polar_event_id").unique(),
    eventType: text("event_type").notNull(),
    icpSegment: text("icp_segment"),
    amountCents: integer("amount_cents").default(0),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("billing_events_workspace_idx").on(t.workspaceId, t.createdAt)]
);

export const aiSpendEvents = pgTable(
  "ai_spend_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    provider: text("provider").notNull(),
    operation: text("operation").notNull(),
    costMicrocents: integer("cost_microcents").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("ai_spend_events_created_idx").on(t.createdAt),
    index("ai_spend_events_workspace_created_idx").on(
      t.workspaceId,
      t.createdAt
    ),
    check("ai_spend_events_cost_nonneg", sql`${t.costMicrocents} >= 0`),
  ]
);
