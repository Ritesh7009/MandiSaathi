# EY Techathon 7.0 — Official Citizen Service Pack Onboarding Guide

MandiSaathi separates platform engineering from organizer-supplied domain data so that when the official EY Techathon 7.0 Citizen Service Journey and Knowledge Pack are distributed, they can be onboarded cleanly **with zero TypeScript code changes** while preserving active sessions and existing MandiSaathi features.

---

## 1. Zero-Code Pack & Journey Onboarding Workflow

All onboarding endpoints require admin credentials (`X-Admin-Key: <ADMIN_API_KEY>` or Firebase Admin token matching `ADMIN_EMAILS`).

### Step A — Register Draft Journey Configuration
`POST /api/v1/service/admin/journeys`
```json
{
  "titleEn": "Official Citizen Service Journey",
  "titleHi": "आधिकारिक नागरिक सेवा यात्रा",
  "titlePa": "ਅਧਿਕਾਰਤ ਨਾਗਰਿਕ ਸੇਵਾ ਯਾਤਰਾ",
  "descriptionEn": "Organizer-approved eligibility, document checklist, and referral workflow.",
  "descriptionHi": "आयोजक-स्वीकृत पात्रता, दस्तावेज़ सूची और मार्गदर्शन प्रक्रिया।",
  "isPubliclyDiscoverable": true,
  "config": {
    "journeyCode": "EY_PS1_OFFICIAL_SERVICE",
    "version": "1.0.0",
    "ruleVersion": "1.0.0",
    "packScope": "ORGANIZER_APPROVED",
    "disclaimerEn": "Official organizer reference navigator — not a sanctioning authority.",
    "disclaimerHi": "यह एक मार्गदर्शक प्रणाली है, आधिकारिक सरकारी स्वीकृति प्राधिकरण नहीं।",
    "pathways": [ ... ],
    "intakeSlots": [ ... ],
    "requirementRules": [ ... ],
    "documentRequirements": [ ... ],
    "referralSummaryConfig": { ... }
  }
}
```
Notice `config` is strictly validated against Zod schemas (`JourneyConfigSchema`) before entering `DRAFT` status.

### Step B — Create Draft Immutable Knowledge Pack
`POST /api/v1/service/admin/knowledge/packs`
```json
{
  "journeyCode": "EY_PS1_OFFICIAL_SERVICE",
  "packVersion": "2026.12-ey.1",
  "packScope": "ORGANIZER_APPROVED",
  "isPubliclySearchable": false
}
```
> Keep `isPubliclySearchable: false` and `isRestricted: true` on uploaded documents if organizer documents are confidential or scoped strictly to authorized active citizen sessions (`PINNED_SESSION` retrieval). Public `/api/v1/service/knowledge/search` (`PUBLIC_OPEN`) automatically excludes restricted documents.

### Step C — Upload Organizer PDFs / TXT / Structured Passages
`POST /api/v1/service/admin/knowledge/packs/:packId/documents` (`multipart/form-data` or JSON):
- Supports `.pdf` (parsed cleanly via `pdf-parse` with page markers preserved), `.txt`, or pre-chunked `sections[]`.
- Extracts chunks with `sourceId`, `documentTitle`, `version`, `publicationDate`, `pageOrSection`, and `relevantText`, populates PostgreSQL `tsvector` search indexes (`search_vector`), and optionally stores embedding vectors if `GEMINI_EMBEDDING_MODEL` is configured.
- Fails closed on duplicate `sourceId` within the same pack or after publishing.

### Step D — Review & Publish (`DRAFT -> REVIEWED -> APPROVED_PUBLISHED`)
Transition both the Knowledge Pack and Journey sequentially:
1. `PATCH /api/v1/service/admin/knowledge/packs/:packId/lifecycle` with `{ "nextStatus": "REVIEWED" }`, then `{ "nextStatus": "APPROVED_PUBLISHED" }`.
2. `PATCH /api/v1/service/admin/journeys/EY_PS1_OFFICIAL_SERVICE/1.0.0/lifecycle` with `{ "nextStatus": "REVIEWED" }`, then `{ "nextStatus": "APPROVED_PUBLISHED" }`.

Once published, a pack is **immutable**. Any future organizer update must create a new version (`1.0.1` / `2026.12-ey.2`), leaving existing active sessions pinned to the exact pack/rule versions they started with (`journeyVersion`, `knowledgePackVersion`, `ruleVersion`, `sourceDocVersionsJson`).

### Step E — Disable Internal Dev Demo Pack
In staging/production once the official organizer pack is live:
```bash
SERVICE_NAVIGATOR_ENABLED=true
SERVICE_ALLOW_DEV_DEMO_JOURNEY=false
```

---

## 2. Database Migration Safety Rules

- **Never run `npm run db:push` against production or live Cloud SQL databases.**
- Inspect generated SQL before deploying:
  ```bash
  npm run db:generate
  npm run db:migrate:check
  ```
- Apply versioned Drizzle migrations against staging first, verify `pg_dump` backup exists (see [`DATABASE_BACKUP_AND_RECOVERY.md`](DATABASE_BACKUP_AND_RECOVERY.md)), then run:
  ```bash
  npm run db:migrate
  ```

---

## 3. Running Evaluation & Retention Sweeps

- **Run Mocked Evaluation (`DEV` or `HELD_OUT`)**:
  ```bash
  curl -X POST http://127.0.0.1:3000/api/v1/service/admin/eval/run \
    -H "Content-Type: application/json" \
    -H "X-Requested-With: MandiSaathi" \
    -H "X-Admin-Key: $ADMIN_API_KEY" \
    -d '{"datasetSplit":"HELD_OUT","executionType":"MOCKED_INTEGRATION","mode":"NAVIGATOR"}'
  ```
- **Run Live Provider Evaluation** (requires `GEMINI_API_KEY`, `GEMINI_NLU_MODEL`, `GEMINI_EXPLANATION_MODEL`):
  Change `"executionType"` to `"LIVE_PROVIDER"`, or run `RUN_LIVE_PROVIDER_TESTS=true npm run test:live`.
- **Purge Expired Sessions, Idempotency Keys, Case Files & Audit Logs**:
  ```bash
  curl -X POST http://127.0.0.1:3000/api/v1/service/admin/retention/purge \
    -H "X-Requested-With: MandiSaathi" \
    -H "X-Admin-Key: $ADMIN_API_KEY"
  ```
