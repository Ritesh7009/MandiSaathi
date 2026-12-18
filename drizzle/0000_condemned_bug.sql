CREATE TABLE IF NOT EXISTS "commodities" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_hi" text NOT NULL,
	"name_pa" text,
	"category" text NOT NULL,
	"default_unit" text DEFAULT 'QUINTAL' NOT NULL,
	"msp_price" integer,
	"msp_season" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "commodities_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "complaint_status_history" (
	"id" serial PRIMARY KEY NOT NULL,
	"complaint_id" integer NOT NULL,
	"previous_status" text,
	"new_status" text NOT NULL,
	"note" text NOT NULL,
	"changed_by" text DEFAULT 'SYSTEM' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "complaints" (
	"id" serial PRIMARY KEY NOT NULL,
	"reference_number" text NOT NULL,
	"tracking_token_hash" text NOT NULL,
	"submission_fingerprint" text NOT NULL,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"state" text NOT NULL,
	"district" text NOT NULL,
	"mandi_code" text,
	"mandi_name" text,
	"farmer_name" text,
	"farmer_phone" text,
	"status" text DEFAULT 'RECORDED' NOT NULL,
	"retention_expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "complaints_reference_number_unique" UNIQUE("reference_number")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "crop_varieties" (
	"id" serial PRIMARY KEY NOT NULL,
	"commodity_code" text NOT NULL,
	"name" text NOT NULL,
	"source" text DEFAULT 'AGMARKNET' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "government_schemes" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_hi" text NOT NULL,
	"name_pa" text,
	"category" text NOT NULL,
	"description_en" text NOT NULL,
	"description_hi" text NOT NULL,
	"description_pa" text,
	"eligibility_en" text NOT NULL,
	"eligibility_hi" text NOT NULL,
	"eligibility_pa" text,
	"documents_en" text NOT NULL,
	"documents_hi" text NOT NULL,
	"documents_pa" text,
	"application_steps_en" text NOT NULL,
	"application_steps_hi" text NOT NULL,
	"application_steps_pa" text,
	"official_url" text NOT NULL,
	"verified_date" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "government_schemes_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ingestion_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"status" text NOT NULL,
	"total_fetched" integer DEFAULT 0 NOT NULL,
	"inserted_count" integer DEFAULT 0 NOT NULL,
	"updated_count" integer DEFAULT 0 NOT NULL,
	"skipped_count" integer DEFAULT 0 NOT NULL,
	"message" text,
	"error_details" text,
	"triggered_by" text NOT NULL,
	"source_url" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mandis" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_hi" text NOT NULL,
	"name_pa" text,
	"state" text NOT NULL,
	"district" text NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mandis_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "notification_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"watchlist_id" integer NOT NULL,
	"commodity_code" text NOT NULL,
	"mandi_code" text NOT NULL,
	"price_date" text NOT NULL,
	"modal_price" integer NOT NULL,
	"previous_price" integer,
	"change_percent" double precision,
	"message" text NOT NULL,
	"acknowledged" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "price_records" (
	"id" serial PRIMARY KEY NOT NULL,
	"commodity_code" text NOT NULL,
	"mandi_code" text NOT NULL,
	"state" text NOT NULL,
	"district" text NOT NULL,
	"min_price" integer NOT NULL,
	"max_price" integer NOT NULL,
	"modal_price" integer NOT NULL,
	"price_date" text NOT NULL,
	"arrival_quantity" double precision,
	"unit" text DEFAULT 'QUINTAL' NOT NULL,
	"variety" text DEFAULT 'Common' NOT NULL,
	"data_source" text NOT NULL,
	"source_url" text,
	"provenance_type" text NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"ingested_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_price_bounds" CHECK ("price_records"."min_price" <= "price_records"."modal_price" AND "price_records"."modal_price" <= "price_records"."max_price"),
	CONSTRAINT "chk_provenance_enum" CHECK ("price_records"."provenance_type" IN ('OFFICIAL_INGESTION', 'HISTORICAL_VERIFIED', 'DEMO_REFERENCE'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_audit_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_id" integer,
	"event_type" text NOT NULL,
	"actor_type" text NOT NULL,
	"details_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"retention_expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_case_files" (
	"id" serial PRIMARY KEY NOT NULL,
	"case_reference" text NOT NULL,
	"session_id" integer NOT NULL,
	"journey_code" text NOT NULL,
	"journey_version" text NOT NULL,
	"knowledge_pack_version" text NOT NULL,
	"credential_hash" text NOT NULL,
	"user_uid" text,
	"readiness_status" text NOT NULL,
	"disclaimer_text" text NOT NULL,
	"structured_payload_json" jsonb NOT NULL,
	"retention_expires_at" timestamp with time zone NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_case_files_case_reference_unique" UNIQUE("case_reference"),
	CONSTRAINT "chk_svc_case_readiness" CHECK ("service_case_files"."readiness_status" IN ('SELF_REPORTED_READY_FOR_SUBMISSION', 'MISSING_REQUIRED_INFO', 'REQUIRES_CLARIFICATION_OR_REVIEW', 'ESCALATED_FOR_HUMAN_ASSISTANCE'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_escalations" (
	"id" serial PRIMARY KEY NOT NULL,
	"escalation_ref" text NOT NULL,
	"session_id" integer NOT NULL,
	"case_file_id" integer,
	"referral_type" text DEFAULT 'CITIZEN_READY_REFERRAL_SUMMARY' NOT NULL,
	"external_submission_verified" boolean DEFAULT false NOT NULL,
	"trigger_reason" text NOT NULL,
	"citizen_note" text,
	"handoff_context_json" jsonb NOT NULL,
	"status" text DEFAULT 'PREPARED_CITIZEN_ACTION' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_escalations_escalation_ref_unique" UNIQUE("escalation_ref")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_eval_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"run_code" text NOT NULL,
	"dataset_split" text NOT NULL,
	"execution_type" text NOT NULL,
	"mode" text NOT NULL,
	"journey_code" text NOT NULL,
	"pack_version" text NOT NULL,
	"models_used_json" jsonb NOT NULL,
	"metrics_json" jsonb NOT NULL,
	"scenario_results_json" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_eval_runs_run_code_unique" UNIQUE("run_code")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_idempotency_keys" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_id" integer NOT NULL,
	"idempotency_key" text NOT NULL,
	"endpoint" text NOT NULL,
	"request_hash" text NOT NULL,
	"response_status" integer NOT NULL,
	"response_body_json" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_journeys" (
	"id" serial PRIMARY KEY NOT NULL,
	"journey_code" text NOT NULL,
	"version" text NOT NULL,
	"pack_scope" text DEFAULT 'DEVELOPMENT_DEMO' NOT NULL,
	"lifecycle_status" text DEFAULT 'DRAFT' NOT NULL,
	"is_publicly_discoverable" boolean DEFAULT false NOT NULL,
	"title_en" text NOT NULL,
	"title_hi" text NOT NULL,
	"title_pa" text,
	"description_en" text NOT NULL,
	"description_hi" text NOT NULL,
	"rule_version" text NOT NULL,
	"config_json" jsonb NOT NULL,
	"approved_by" text,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_svc_journey_scope" CHECK ("service_journeys"."pack_scope" IN ('DEVELOPMENT_DEMO', 'ORGANIZER_APPROVED')),
	CONSTRAINT "chk_svc_journey_lifecycle" CHECK ("service_journeys"."lifecycle_status" IN ('DRAFT', 'REVIEWED', 'APPROVED_PUBLISHED', 'RETIRED'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_knowledge_chunks" (
	"id" serial PRIMARY KEY NOT NULL,
	"document_id" integer NOT NULL,
	"pack_id" integer NOT NULL,
	"chunk_index" integer NOT NULL,
	"page_or_section" text NOT NULL,
	"heading" text DEFAULT '' NOT NULL,
	"relevant_text" text NOT NULL,
	"language" text DEFAULT 'en' NOT NULL,
	"search_vector" "tsvector",
	"embedding_json" jsonb,
	"token_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_knowledge_documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"pack_id" integer NOT NULL,
	"source_id" text NOT NULL,
	"document_title" text NOT NULL,
	"version" text NOT NULL,
	"publication_date" text NOT NULL,
	"mime_type" text DEFAULT 'text/plain' NOT NULL,
	"checksum_sha256" text NOT NULL,
	"is_restricted" boolean DEFAULT true NOT NULL,
	"uploaded_by" text DEFAULT 'SYSTEM' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_knowledge_packs" (
	"id" serial PRIMARY KEY NOT NULL,
	"journey_code" text NOT NULL,
	"pack_version" text NOT NULL,
	"pack_scope" text DEFAULT 'DEVELOPMENT_DEMO' NOT NULL,
	"lifecycle_status" text DEFAULT 'DRAFT' NOT NULL,
	"is_publicly_searchable" boolean DEFAULT false NOT NULL,
	"manifest_sha256" text NOT NULL,
	"approved_by" text,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_svc_kpack_scope" CHECK ("service_knowledge_packs"."pack_scope" IN ('DEVELOPMENT_DEMO', 'ORGANIZER_APPROVED')),
	CONSTRAINT "chk_svc_kpack_lifecycle" CHECK ("service_knowledge_packs"."lifecycle_status" IN ('DRAFT', 'REVIEWED', 'APPROVED_PUBLISHED', 'RETIRED'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_session_turns" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_id" integer NOT NULL,
	"turn_number" integer NOT NULL,
	"input_mode" text NOT NULL,
	"redacted_user_text" text NOT NULL,
	"provider_confidence" double precision,
	"confirmed_at" timestamp with time zone,
	"extracted_json" jsonb,
	"stage_before" text NOT NULL,
	"stage_after" text NOT NULL,
	"assistant_message" text NOT NULL,
	"claim_verifications_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"citations_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"latency_ms" integer DEFAULT 0 NOT NULL,
	"llm_input_tokens" integer,
	"llm_output_tokens" integer,
	"estimated_cost_usd" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_public_id" text NOT NULL,
	"credential_hash" text NOT NULL,
	"user_uid" text,
	"journey_code" text NOT NULL,
	"journey_version" text NOT NULL,
	"knowledge_pack_id" integer NOT NULL,
	"knowledge_pack_version" text NOT NULL,
	"rule_version" text NOT NULL,
	"source_doc_versions_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pack_scope" text DEFAULT 'DEVELOPMENT_DEMO' NOT NULL,
	"language" text DEFAULT 'hi' NOT NULL,
	"current_stage" text DEFAULT 'INTENT_IDENTIFICATION' NOT NULL,
	"selected_pathway_code" text,
	"version" integer DEFAULT 1 NOT NULL,
	"collected_facts_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"requirement_assessment_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"checklist_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"uncertainty_flag" boolean DEFAULT false NOT NULL,
	"uncertainty_reason" text,
	"pending_confirmation_json" jsonb,
	"turn_count" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"retention_expires_at" timestamp with time zone NOT NULL,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_sessions_session_public_id_unique" UNIQUE("session_public_id"),
	CONSTRAINT "service_sessions_credential_hash_unique" UNIQUE("credential_hash")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"email" text NOT NULL,
	"display_name" text,
	"preferred_language" text DEFAULT 'hi' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "watchlists" (
	"id" serial PRIMARY KEY NOT NULL,
	"owner_key" text NOT NULL,
	"user_uid" text,
	"saved_crops" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"saved_mandis" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"preferred_district" text,
	"alerts_enabled" boolean DEFAULT false NOT NULL,
	"alert_frequency" text DEFAULT 'DAILY_MORNING' NOT NULL,
	"percentage_change_threshold" integer DEFAULT 5 NOT NULL,
	"notification_permission" text DEFAULT 'default' NOT NULL,
	"last_notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "watchlists_owner_key_unique" UNIQUE("owner_key")
);
--> statement-breakpoint
ALTER TABLE "complaint_status_history" ADD CONSTRAINT "complaint_status_history_complaint_id_complaints_id_fk" FOREIGN KEY ("complaint_id") REFERENCES "public"."complaints"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crop_varieties" ADD CONSTRAINT "crop_varieties_commodity_code_commodities_code_fk" FOREIGN KEY ("commodity_code") REFERENCES "public"."commodities"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_events" ADD CONSTRAINT "notification_events_watchlist_id_watchlists_id_fk" FOREIGN KEY ("watchlist_id") REFERENCES "public"."watchlists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_records" ADD CONSTRAINT "price_records_commodity_code_commodities_code_fk" FOREIGN KEY ("commodity_code") REFERENCES "public"."commodities"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_records" ADD CONSTRAINT "price_records_mandi_code_mandis_code_fk" FOREIGN KEY ("mandi_code") REFERENCES "public"."mandis"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_audit_events" ADD CONSTRAINT "service_audit_events_session_id_service_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."service_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_case_files" ADD CONSTRAINT "service_case_files_session_id_service_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."service_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_case_files" ADD CONSTRAINT "service_case_files_user_uid_users_uid_fk" FOREIGN KEY ("user_uid") REFERENCES "public"."users"("uid") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_escalations" ADD CONSTRAINT "service_escalations_session_id_service_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."service_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_escalations" ADD CONSTRAINT "service_escalations_case_file_id_service_case_files_id_fk" FOREIGN KEY ("case_file_id") REFERENCES "public"."service_case_files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_idempotency_keys" ADD CONSTRAINT "service_idempotency_keys_session_id_service_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."service_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_knowledge_chunks" ADD CONSTRAINT "service_knowledge_chunks_document_id_service_knowledge_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."service_knowledge_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_knowledge_chunks" ADD CONSTRAINT "service_knowledge_chunks_pack_id_service_knowledge_packs_id_fk" FOREIGN KEY ("pack_id") REFERENCES "public"."service_knowledge_packs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_knowledge_documents" ADD CONSTRAINT "service_knowledge_documents_pack_id_service_knowledge_packs_id_fk" FOREIGN KEY ("pack_id") REFERENCES "public"."service_knowledge_packs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_session_turns" ADD CONSTRAINT "service_session_turns_session_id_service_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."service_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_sessions" ADD CONSTRAINT "service_sessions_user_uid_users_uid_fk" FOREIGN KEY ("user_uid") REFERENCES "public"."users"("uid") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_sessions" ADD CONSTRAINT "service_sessions_knowledge_pack_id_service_knowledge_packs_id_fk" FOREIGN KEY ("knowledge_pack_id") REFERENCES "public"."service_knowledge_packs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlists" ADD CONSTRAINT "watchlists_user_uid_users_uid_fk" FOREIGN KEY ("user_uid") REFERENCES "public"."users"("uid") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_complaint_history_cid" ON "complaint_status_history" USING btree ("complaint_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_complaints_fingerprint" ON "complaints" USING btree ("submission_fingerprint","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_complaints_retention" ON "complaints" USING btree ("retention_expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_crop_varieties_comm_name" ON "crop_varieties" USING btree ("commodity_code","name");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_mandis_state_district" ON "mandis" USING btree ("state","district");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_notif_watchlist_created" ON "notification_events" USING btree ("watchlist_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_price_records_slot" ON "price_records" USING btree ("commodity_code","mandi_code","price_date","variety");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_price_records_date_prov" ON "price_records" USING btree ("price_date","provenance_type");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_price_records_comm_mandi" ON "price_records" USING btree ("commodity_code","mandi_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_price_records_state_dist" ON "price_records" USING btree ("state","district");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_svc_audit_session_created" ON "service_audit_events" USING btree ("session_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_svc_audit_retention" ON "service_audit_events" USING btree ("retention_expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_svc_cases_session" ON "service_case_files" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_svc_cases_uid" ON "service_case_files" USING btree ("user_uid");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_svc_escalations_session" ON "service_escalations" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_svc_idempotency_key" ON "service_idempotency_keys" USING btree ("session_id","idempotency_key","endpoint");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_svc_idempotency_expires" ON "service_idempotency_keys" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_svc_journeys_code_ver" ON "service_journeys" USING btree ("journey_code","version");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_svc_journeys_scope_status" ON "service_journeys" USING btree ("pack_scope","lifecycle_status");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_svc_kchunks_doc_idx" ON "service_knowledge_chunks" USING btree ("document_id","chunk_index");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_svc_kchunks_pack" ON "service_knowledge_chunks" USING btree ("pack_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_svc_kchunks_fts" ON "service_knowledge_chunks" USING gin ("search_vector");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_svc_kdocs_pack_source" ON "service_knowledge_documents" USING btree ("pack_id","source_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_svc_kdocs_pack" ON "service_knowledge_documents" USING btree ("pack_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_svc_kpacks_journey_ver" ON "service_knowledge_packs" USING btree ("journey_code","pack_version");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_svc_kpacks_scope_status" ON "service_knowledge_packs" USING btree ("pack_scope","lifecycle_status");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_svc_turns_session_num" ON "service_session_turns" USING btree ("session_id","turn_number");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_svc_sessions_uid_updated" ON "service_sessions" USING btree ("user_uid","updated_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_svc_sessions_journey_stage" ON "service_sessions" USING btree ("journey_code","current_stage");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_svc_sessions_retention" ON "service_sessions" USING btree ("retention_expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_watchlists_uid" ON "watchlists" USING btree ("user_uid");