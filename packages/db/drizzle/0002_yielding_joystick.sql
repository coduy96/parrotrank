CREATE TABLE "ai_spend_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"project_id" uuid,
	"provider" text NOT NULL,
	"operation" text NOT NULL,
	"cost_microcents" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_spend_events_cost_nonneg" CHECK ("ai_spend_events"."cost_microcents" >= 0)
);
--> statement-breakpoint
ALTER TABLE "oauth_tokens" ADD COLUMN "refresh_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "oauth_tokens" ADD COLUMN "revoked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "workspace_billing" ADD COLUMN "save_offer_redeemed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "workspace_billing" ADD COLUMN "last_billing_event_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "workspace_billing" ADD COLUMN "billing_cycle_reset_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ai_spend_events" ADD CONSTRAINT "ai_spend_events_workspace_id_organizations_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_spend_events" ADD CONSTRAINT "ai_spend_events_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_spend_events_created_idx" ON "ai_spend_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "ai_spend_events_workspace_created_idx" ON "ai_spend_events" USING btree ("workspace_id","created_at");--> statement-breakpoint
ALTER TABLE "workspace_billing" ADD CONSTRAINT "workspace_billing_burst_credits_nonneg" CHECK ("workspace_billing"."burst_credits_balance" >= 0);--> statement-breakpoint
ALTER TABLE "workspace_billing" ADD CONSTRAINT "workspace_billing_monthly_generations_nonneg" CHECK ("workspace_billing"."monthly_generations_used" >= 0);