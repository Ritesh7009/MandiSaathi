import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector';
  },
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  preferredLanguage: text('preferred_language').notNull().default('hi'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const commodities = pgTable('commodities', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  nameEn: text('name_en').notNull(),
  nameHi: text('name_hi').notNull(),
  namePa: text('name_pa'),
  category: text('category').notNull(),
  defaultUnit: text('default_unit').notNull().default('QUINTAL'),
  mspPrice: integer('msp_price'),
  mspSeason: text('msp_season'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const mandis = pgTable(
  'mandis',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    nameEn: text('name_en').notNull(),
    nameHi: text('name_hi').notNull(),
    namePa: text('name_pa'),
    state: text('state').notNull(),
    district: text('district').notNull(),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_mandis_state_district').on(table.state, table.district)],
);

export const cropVarieties = pgTable(
  'crop_varieties',
  {
    id: serial('id').primaryKey(),
    commodityCode: text('commodity_code')
      .notNull()
      .references(() => commodities.code, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    source: text('source').notNull().default('AGMARKNET'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_crop_varieties_comm_name').on(table.commodityCode, table.name)],
);

export const priceRecords = pgTable(
  'price_records',
  {
    id: serial('id').primaryKey(),
    commodityCode: text('commodity_code')
      .notNull()
      .references(() => commodities.code, { onDelete: 'cascade' }),
    mandiCode: text('mandi_code')
      .notNull()
      .references(() => mandis.code, { onDelete: 'cascade' }),
    state: text('state').notNull(),
    district: text('district').notNull(),
    minPrice: integer('min_price').notNull(),
    maxPrice: integer('max_price').notNull(),
    modalPrice: integer('modal_price').notNull(),
    priceDate: text('price_date').notNull(),
    arrivalQuantity: doublePrecision('arrival_quantity'),
    unit: text('unit').notNull().default('QUINTAL'),
    variety: text('variety').notNull().default('Common'),
    dataSource: text('data_source').notNull(),
    sourceUrl: text('source_url'),
    provenanceType: text('provenance_type').notNull(),
    verified: boolean('verified').notNull().default(false),
    ingestedAt: timestamp('ingested_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_price_records_slot').on(
      table.commodityCode,
      table.mandiCode,
      table.priceDate,
      table.variety,
    ),
    index('idx_price_records_date_prov').on(table.priceDate, table.provenanceType),
    index('idx_price_records_comm_mandi').on(table.commodityCode, table.mandiCode),
    index('idx_price_records_state_dist').on(table.state, table.district),
    check('chk_price_bounds', sql`${table.minPrice} <= ${table.modalPrice} AND ${table.modalPrice} <= ${table.maxPrice}`),
    check(
      'chk_provenance_enum',
      sql`${table.provenanceType} IN ('OFFICIAL_INGESTION', 'HISTORICAL_VERIFIED', 'DEMO_REFERENCE')`,
    ),
  ],
);

export const ingestionRuns = pgTable('ingestion_runs', {
  id: serial('id').primaryKey(),
  startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  status: text('status').notNull(),
  totalFetched: integer('total_fetched').notNull().default(0),
  insertedCount: integer('inserted_count').notNull().default(0),
  updatedCount: integer('updated_count').notNull().default(0),
  skippedCount: integer('skipped_count').notNull().default(0),
  message: text('message'),
  errorDetails: text('error_details'),
  triggeredBy: text('triggered_by').notNull(),
  sourceUrl: text('source_url'),
});

export const governmentSchemes = pgTable('government_schemes', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  nameEn: text('name_en').notNull(),
  nameHi: text('name_hi').notNull(),
  namePa: text('name_pa'),
  category: text('category').notNull(),
  descriptionEn: text('description_en').notNull(),
  descriptionHi: text('description_hi').notNull(),
  descriptionPa: text('description_pa'),
  eligibilityEn: text('eligibility_en').notNull(),
  eligibilityHi: text('eligibility_hi').notNull(),
  eligibilityPa: text('eligibility_pa'),
  documentsEn: text('documents_en').notNull(),
  documentsHi: text('documents_hi').notNull(),
  documentsPa: text('documents_pa'),
  applicationStepsEn: text('application_steps_en').notNull(),
  applicationStepsHi: text('application_steps_hi').notNull(),
  applicationStepsPa: text('application_steps_pa'),
  officialUrl: text('official_url').notNull(),
  verifiedDate: text('verified_date').notNull(),
  active: boolean('active').notNull().default(true),
});

export const complaints = pgTable(
  'complaints',
  {
    id: serial('id').primaryKey(),
    referenceNumber: text('reference_number').notNull().unique(),
    trackingTokenHash: text('tracking_token_hash').notNull(),
    submissionFingerprint: text('submission_fingerprint').notNull(),
    category: text('category').notNull(),
    description: text('description').notNull(),
    state: text('state').notNull(),
    district: text('district').notNull(),
    mandiCode: text('mandi_code'),
    mandiName: text('mandi_name'),
    farmerName: text('farmer_name'),
    farmerPhone: text('farmer_phone'),
    status: text('status').notNull().default('RECORDED'),
    retentionExpiresAt: timestamp('retention_expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_complaints_fingerprint').on(table.submissionFingerprint, table.createdAt),
    index('idx_complaints_retention').on(table.retentionExpiresAt),
  ],
);

export const complaintStatusHistory = pgTable(
  'complaint_status_history',
  {
    id: serial('id').primaryKey(),
    complaintId: integer('complaint_id')
      .notNull()
      .references(() => complaints.id, { onDelete: 'cascade' }),
    previousStatus: text('previous_status'),
    newStatus: text('new_status').notNull(),
    note: text('note').notNull(),
    changedBy: text('changed_by').notNull().default('SYSTEM'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_complaint_history_cid').on(table.complaintId, table.createdAt)],
);

export const watchlists = pgTable(
  'watchlists',
  {
    id: serial('id').primaryKey(),
    ownerKey: text('owner_key').notNull().unique(),
    userUid: text('user_uid').references(() => users.uid, { onDelete: 'set null' }),
    savedCrops: jsonb('saved_crops').$type<string[]>().notNull().default([]),
    savedMandis: jsonb('saved_mandis').$type<string[]>().notNull().default([]),
    preferredDistrict: text('preferred_district'),
    alertsEnabled: boolean('alerts_enabled').notNull().default(false),
    alertFrequency: text('alert_frequency').notNull().default('DAILY_MORNING'),
    percentageChangeThreshold: integer('percentage_change_threshold').notNull().default(5),
    notificationPermission: text('notification_permission').notNull().default('default'),
    lastNotifiedAt: timestamp('last_notified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_watchlists_uid').on(table.userUid)],
);

export const notificationEvents = pgTable(
  'notification_events',
  {
    id: serial('id').primaryKey(),
    watchlistId: integer('watchlist_id')
      .notNull()
      .references(() => watchlists.id, { onDelete: 'cascade' }),
    commodityCode: text('commodity_code').notNull(),
    mandiCode: text('mandi_code').notNull(),
    priceDate: text('price_date').notNull(),
    modalPrice: integer('modal_price').notNull(),
    previousPrice: integer('previous_price'),
    changePercent: doublePrecision('change_percent'),
    message: text('message').notNull(),
    acknowledged: boolean('acknowledged').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_notif_watchlist_created').on(table.watchlistId, table.createdAt)],
);

export const complaintsRelations = relations(complaints, ({ many }) => ({
  history: many(complaintStatusHistory),
}));

export const complaintStatusHistoryRelations = relations(complaintStatusHistory, ({ one }) => ({
  complaint: one(complaints, {
    fields: [complaintStatusHistory.complaintId],
    references: [complaints.id],
  }),
}));

export const watchlistsRelations = relations(watchlists, ({ many }) => ({
  notifications: many(notificationEvents),
}));

export const notificationEventsRelations = relations(notificationEvents, ({ one }) => ({
  watchlist: one(watchlists, {
    fields: [notificationEvents.watchlistId],
    references: [watchlists.id],
  }),
}));

// ============================================================================
// EY Techathon 7.0 PS1: Citizen Service Navigator Tables (Strictly Additive)
// ============================================================================

export const serviceJourneys = pgTable(
  'service_journeys',
  {
    id: serial('id').primaryKey(),
    journeyCode: text('journey_code').notNull(),
    version: text('version').notNull(),
    packScope: text('pack_scope').notNull().default('DEVELOPMENT_DEMO'),
    lifecycleStatus: text('lifecycle_status').notNull().default('DRAFT'),
    isPubliclyDiscoverable: boolean('is_publicly_discoverable').notNull().default(false),
    titleEn: text('title_en').notNull(),
    titleHi: text('title_hi').notNull(),
    titlePa: text('title_pa'),
    descriptionEn: text('description_en').notNull(),
    descriptionHi: text('description_hi').notNull(),
    ruleVersion: text('rule_version').notNull(),
    configJson: jsonb('config_json').$type<Record<string, unknown>>().notNull(),
    approvedBy: text('approved_by'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_svc_journeys_code_ver').on(table.journeyCode, table.version),
    index('idx_svc_journeys_scope_status').on(table.packScope, table.lifecycleStatus),
    check('chk_svc_journey_scope', sql`${table.packScope} IN ('DEVELOPMENT_DEMO', 'ORGANIZER_APPROVED')`),
    check(
      'chk_svc_journey_lifecycle',
      sql`${table.lifecycleStatus} IN ('DRAFT', 'REVIEWED', 'APPROVED_PUBLISHED', 'RETIRED')`,
    ),
  ],
);

export const serviceKnowledgePacks = pgTable(
  'service_knowledge_packs',
  {
    id: serial('id').primaryKey(),
    journeyCode: text('journey_code').notNull(),
    packVersion: text('pack_version').notNull(),
    packScope: text('pack_scope').notNull().default('DEVELOPMENT_DEMO'),
    lifecycleStatus: text('lifecycle_status').notNull().default('DRAFT'),
    isPubliclySearchable: boolean('is_publicly_searchable').notNull().default(false),
    manifestSha256: text('manifest_sha256').notNull(),
    approvedBy: text('approved_by'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_svc_kpacks_journey_ver').on(table.journeyCode, table.packVersion),
    index('idx_svc_kpacks_scope_status').on(table.packScope, table.lifecycleStatus),
    check('chk_svc_kpack_scope', sql`${table.packScope} IN ('DEVELOPMENT_DEMO', 'ORGANIZER_APPROVED')`),
    check(
      'chk_svc_kpack_lifecycle',
      sql`${table.lifecycleStatus} IN ('DRAFT', 'REVIEWED', 'APPROVED_PUBLISHED', 'RETIRED')`,
    ),
  ],
);

export const serviceKnowledgeDocuments = pgTable(
  'service_knowledge_documents',
  {
    id: serial('id').primaryKey(),
    packId: integer('pack_id')
      .notNull()
      .references(() => serviceKnowledgePacks.id, { onDelete: 'cascade' }),
    sourceId: text('source_id').notNull(),
    documentTitle: text('document_title').notNull(),
    version: text('version').notNull(),
    publicationDate: text('publication_date').notNull(),
    mimeType: text('mime_type').notNull().default('text/plain'),
    checksumSha256: text('checksum_sha256').notNull(),
    isRestricted: boolean('is_restricted').notNull().default(true),
    uploadedBy: text('uploaded_by').notNull().default('SYSTEM'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_svc_kdocs_pack_source').on(table.packId, table.sourceId),
    index('idx_svc_kdocs_pack').on(table.packId),
  ],
);

export const serviceKnowledgeChunks = pgTable(
  'service_knowledge_chunks',
  {
    id: serial('id').primaryKey(),
    documentId: integer('document_id')
      .notNull()
      .references(() => serviceKnowledgeDocuments.id, { onDelete: 'cascade' }),
    packId: integer('pack_id')
      .notNull()
      .references(() => serviceKnowledgePacks.id, { onDelete: 'cascade' }),
    chunkIndex: integer('chunk_index').notNull(),
    pageOrSection: text('page_or_section').notNull(),
    heading: text('heading').notNull().default(''),
    relevantText: text('relevant_text').notNull(),
    language: text('language').notNull().default('en'),
    searchVector: tsvector('search_vector'),
    embeddingJson: jsonb('embedding_json').$type<number[] | null>(),
    tokenCount: integer('token_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_svc_kchunks_doc_idx').on(table.documentId, table.chunkIndex),
    index('idx_svc_kchunks_pack').on(table.packId),
    index('idx_svc_kchunks_fts').using('gin', table.searchVector),
  ],
);

export const serviceSessions = pgTable(
  'service_sessions',
  {
    id: serial('id').primaryKey(),
    sessionPublicId: text('session_public_id').notNull().unique(),
    credentialHash: text('credential_hash').notNull().unique(),
    userUid: text('user_uid').references(() => users.uid, { onDelete: 'set null' }),
    journeyCode: text('journey_code').notNull(),
    journeyVersion: text('journey_version').notNull(),
    knowledgePackId: integer('knowledge_pack_id')
      .notNull()
      .references(() => serviceKnowledgePacks.id, { onDelete: 'restrict' }),
    knowledgePackVersion: text('knowledge_pack_version').notNull(),
    ruleVersion: text('rule_version').notNull(),
    sourceDocVersionsJson: jsonb('source_doc_versions_json')
      .$type<Array<{ sourceId: string; version: string; documentTitle: string }>>()
      .notNull()
      .default([]),
    packScope: text('pack_scope').notNull().default('DEVELOPMENT_DEMO'),
    language: text('language').notNull().default('hi'),
    currentStage: text('current_stage').notNull().default('INTENT_IDENTIFICATION'),
    selectedPathwayCode: text('selected_pathway_code'),
    version: integer('version').notNull().default(1),
    collectedFactsJson: jsonb('collected_facts_json').$type<Record<string, unknown>>().notNull().default({}),
    requirementAssessmentJson: jsonb('requirement_assessment_json').$type<Record<string, unknown>>().notNull().default({}),
    checklistJson: jsonb('checklist_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    uncertaintyFlag: boolean('uncertainty_flag').notNull().default(false),
    uncertaintyReason: text('uncertainty_reason'),
    pendingConfirmationJson: jsonb('pending_confirmation_json').$type<Record<string, unknown> | null>(),
    turnCount: integer('turn_count').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    retentionExpiresAt: timestamp('retention_expires_at', { withTimezone: true }).notNull(),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_svc_sessions_uid_updated').on(table.userUid, table.updatedAt),
    index('idx_svc_sessions_journey_stage').on(table.journeyCode, table.currentStage),
    index('idx_svc_sessions_retention').on(table.retentionExpiresAt),
  ],
);

export const serviceSessionTurns = pgTable(
  'service_session_turns',
  {
    id: serial('id').primaryKey(),
    sessionId: integer('session_id')
      .notNull()
      .references(() => serviceSessions.id, { onDelete: 'cascade' }),
    turnNumber: integer('turn_number').notNull(),
    inputMode: text('input_mode').notNull(),
    redactedUserText: text('redacted_user_text').notNull(),
    providerConfidence: doublePrecision('provider_confidence'),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    extractedJson: jsonb('extracted_json').$type<Record<string, unknown>>(),
    stageBefore: text('stage_before').notNull(),
    stageAfter: text('stage_after').notNull(),
    assistantMessage: text('assistant_message').notNull(),
    claimVerificationsJson: jsonb('claim_verifications_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    citationsJson: jsonb('citations_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    latencyMs: integer('latency_ms').notNull().default(0),
    llmInputTokens: integer('llm_input_tokens'),
    llmOutputTokens: integer('llm_output_tokens'),
    estimatedCostUsd: doublePrecision('estimated_cost_usd'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_svc_turns_session_num').on(table.sessionId, table.turnNumber)],
);

export const serviceCaseFiles = pgTable(
  'service_case_files',
  {
    id: serial('id').primaryKey(),
    caseReference: text('case_reference').notNull().unique(),
    sessionId: integer('session_id')
      .notNull()
      .references(() => serviceSessions.id, { onDelete: 'cascade' }),
    journeyCode: text('journey_code').notNull(),
    journeyVersion: text('journey_version').notNull(),
    knowledgePackVersion: text('knowledge_pack_version').notNull(),
    credentialHash: text('credential_hash').notNull(),
    userUid: text('user_uid').references(() => users.uid, { onDelete: 'set null' }),
    readinessStatus: text('readiness_status').notNull(),
    disclaimerText: text('disclaimer_text').notNull(),
    structuredPayloadJson: jsonb('structured_payload_json').$type<Record<string, unknown>>().notNull(),
    retentionExpiresAt: timestamp('retention_expires_at', { withTimezone: true }).notNull(),
    generatedAt: timestamp('generated_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_svc_cases_session').on(table.sessionId),
    index('idx_svc_cases_uid').on(table.userUid),
    check(
      'chk_svc_case_readiness',
      sql`${table.readinessStatus} IN ('SELF_REPORTED_READY_FOR_SUBMISSION', 'MISSING_REQUIRED_INFO', 'REQUIRES_CLARIFICATION_OR_REVIEW', 'ESCALATED_FOR_HUMAN_ASSISTANCE')`,
    ),
  ],
);

export const serviceEscalations = pgTable(
  'service_escalations',
  {
    id: serial('id').primaryKey(),
    escalationRef: text('escalation_ref').notNull().unique(),
    sessionId: integer('session_id')
      .notNull()
      .references(() => serviceSessions.id, { onDelete: 'cascade' }),
    caseFileId: integer('case_file_id').references(() => serviceCaseFiles.id, { onDelete: 'set null' }),
    referralType: text('referral_type').notNull().default('CITIZEN_READY_REFERRAL_SUMMARY'),
    externalSubmissionVerified: boolean('external_submission_verified').notNull().default(false),
    triggerReason: text('trigger_reason').notNull(),
    citizenNote: text('citizen_note'),
    handoffContextJson: jsonb('handoff_context_json').$type<Record<string, unknown>>().notNull(),
    status: text('status').notNull().default('PREPARED_CITIZEN_ACTION'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_svc_escalations_session').on(table.sessionId)],
);

export const serviceIdempotencyKeys = pgTable(
  'service_idempotency_keys',
  {
    id: serial('id').primaryKey(),
    sessionId: integer('session_id')
      .notNull()
      .references(() => serviceSessions.id, { onDelete: 'cascade' }),
    idempotencyKey: text('idempotency_key').notNull(),
    endpoint: text('endpoint').notNull(),
    requestHash: text('request_hash').notNull(),
    responseStatus: integer('response_status').notNull(),
    responseBodyJson: jsonb('response_body_json').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex('uq_svc_idempotency_key').on(table.sessionId, table.idempotencyKey, table.endpoint),
    index('idx_svc_idempotency_expires').on(table.expiresAt),
  ],
);

export const serviceAuditEvents = pgTable(
  'service_audit_events',
  {
    id: serial('id').primaryKey(),
    sessionId: integer('session_id').references(() => serviceSessions.id, { onDelete: 'set null' }),
    eventType: text('event_type').notNull(),
    actorType: text('actor_type').notNull(),
    detailsJson: jsonb('details_json').$type<Record<string, unknown>>().notNull().default({}),
    retentionExpiresAt: timestamp('retention_expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_svc_audit_session_created').on(table.sessionId, table.createdAt),
    index('idx_svc_audit_retention').on(table.retentionExpiresAt),
  ],
);

export const serviceEvalRuns = pgTable('service_eval_runs', {
  id: serial('id').primaryKey(),
  runCode: text('run_code').notNull().unique(),
  datasetSplit: text('dataset_split').notNull(),
  executionType: text('execution_type').notNull(),
  mode: text('mode').notNull(),
  journeyCode: text('journey_code').notNull(),
  packVersion: text('pack_version').notNull(),
  modelsUsedJson: jsonb('models_used_json').$type<Record<string, unknown>>().notNull(),
  metricsJson: jsonb('metrics_json').$type<Record<string, unknown>>().notNull(),
  scenarioResultsJson: jsonb('scenario_results_json').$type<Array<Record<string, unknown>>>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const serviceAiUsageLedger = pgTable(
  'service_ai_usage_ledger',
  {
    id: serial('id').primaryKey(),
    usageDateUtc: text('usage_date_utc').notNull(),
    provider: text('provider').notNull(),
    accountScope: text('account_scope').notNull(),
    model: text('model').notNull(),
    requestCount: integer('request_count').notNull().default(0),
    reservedTokens: integer('reserved_tokens').notNull().default(0),
    actualInputTokens: integer('actual_input_tokens').notNull().default(0),
    actualOutputTokens: integer('actual_output_tokens').notNull().default(0),
    totalConsumedTokens: integer('total_consumed_tokens').notNull().default(0),
    failedRequestCount: integer('failed_request_count').notNull().default(0),
    missingUsageCount: integer('missing_usage_count').notNull().default(0),
    deterministicSkips: integer('deterministic_skips').notNull().default(0),
    knowledgeCacheHits: integer('knowledge_cache_hits').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_svc_ai_usage_day_scope_model').on(
      table.usageDateUtc,
      table.provider,
      table.accountScope,
      table.model,
    ),
    index('idx_svc_ai_usage_day_provider').on(table.usageDateUtc, table.provider, table.accountScope),
  ],
);

export const serviceKnowledgePacksRelations = relations(serviceKnowledgePacks, ({ many }) => ({
  documents: many(serviceKnowledgeDocuments),
}));

export const serviceKnowledgeDocumentsRelations = relations(serviceKnowledgeDocuments, ({ one, many }) => ({
  pack: one(serviceKnowledgePacks, {
    fields: [serviceKnowledgeDocuments.packId],
    references: [serviceKnowledgePacks.id],
  }),
  chunks: many(serviceKnowledgeChunks),
}));

export const serviceKnowledgeChunksRelations = relations(serviceKnowledgeChunks, ({ one }) => ({
  document: one(serviceKnowledgeDocuments, {
    fields: [serviceKnowledgeChunks.documentId],
    references: [serviceKnowledgeDocuments.id],
  }),
  pack: one(serviceKnowledgePacks, {
    fields: [serviceKnowledgeChunks.packId],
    references: [serviceKnowledgePacks.id],
  }),
}));

export const serviceSessionsRelations = relations(serviceSessions, ({ many }) => ({
  turns: many(serviceSessionTurns),
  caseFiles: many(serviceCaseFiles),
  escalations: many(serviceEscalations),
}));

export const serviceSessionTurnsRelations = relations(serviceSessionTurns, ({ one }) => ({
  session: one(serviceSessions, {
    fields: [serviceSessionTurns.sessionId],
    references: [serviceSessions.id],
  }),
}));

export const serviceCaseFilesRelations = relations(serviceCaseFiles, ({ one }) => ({
  session: one(serviceSessions, {
    fields: [serviceCaseFiles.sessionId],
    references: [serviceSessions.id],
  }),
}));

export const serviceEscalationsRelations = relations(serviceEscalations, ({ one }) => ({
  session: one(serviceSessions, {
    fields: [serviceEscalations.sessionId],
    references: [serviceSessions.id],
  }),
  caseFile: one(serviceCaseFiles, {
    fields: [serviceEscalations.caseFileId],
    references: [serviceCaseFiles.id],
  }),
}));
