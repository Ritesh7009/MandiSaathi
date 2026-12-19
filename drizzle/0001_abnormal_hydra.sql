CREATE TABLE "service_ai_usage_ledger" (
	"id" serial PRIMARY KEY NOT NULL,
	"usage_date_utc" text NOT NULL,
	"provider" text NOT NULL,
	"account_scope" text NOT NULL,
	"model" text NOT NULL,
	"request_count" integer DEFAULT 0 NOT NULL,
	"reserved_tokens" integer DEFAULT 0 NOT NULL,
	"actual_input_tokens" integer DEFAULT 0 NOT NULL,
	"actual_output_tokens" integer DEFAULT 0 NOT NULL,
	"total_consumed_tokens" integer DEFAULT 0 NOT NULL,
	"failed_request_count" integer DEFAULT 0 NOT NULL,
	"missing_usage_count" integer DEFAULT 0 NOT NULL,
	"deterministic_skips" integer DEFAULT 0 NOT NULL,
	"knowledge_cache_hits" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_svc_ai_usage_day_scope_model" ON "service_ai_usage_ledger" USING btree ("usage_date_utc","provider","account_scope","model");--> statement-breakpoint
CREATE INDEX "idx_svc_ai_usage_day_provider" ON "service_ai_usage_ledger" USING btree ("usage_date_utc","provider","account_scope");