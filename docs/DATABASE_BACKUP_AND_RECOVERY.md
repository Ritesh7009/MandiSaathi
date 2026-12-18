# MandiSaathi PostgreSQL Backup, Migration & Recovery Runbook

## 1. Canonical Database Engine
- **Engine**: Cloud SQL PostgreSQL (`turnkey-pipe-6n96h:asia-southeast1:ai-studio-ec9b95e5`, database `mandisaathi`)
- **Schema Owner**: Drizzle ORM schema in `src/db/schema.ts` managed via `drizzle-kit` (`src/db/drizzle.config.ts`)
- **Tables (11)**:
  1. `commodities`
  2. `mandis`
  3. `price_records` (unique constraint `commodity_code + mandi_code + price_date + variety`)
  4. `ingestion_runs`
  5. `government_schemes`
  6. `complaints` (SHA-256 `tracking_token_hash`, 365-day `retention_expires_at`)
  7. `complaint_status_history`
  8. `watchlists`
  9. `notification_events`
  10. `weather_cache`
  11. `users`

---

## 2. Schema Migration Procedure (Version-Controlled SQL Migrations)
- **NEVER run `npm run db:push` against production.** `db:push` is strictly restricted to ephemeral local experiments.
1. Modify `src/db/schema.ts` using strictly additive changes whenever possible.
2. Generate a version-controlled SQL migration under `drizzle/`:
   ```bash
   npm run db:generate
   ```
3. Run the automated non-destructive DDL audit and manually review every generated `.sql` file:
   ```bash
   npm run db:migrate:check
   ```
   Confirm zero unapproved `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `DELETE`, or lossy `ALTER COLUMN TYPE` statements exist.
4. Test the generated migration against an **isolated staging PostgreSQL database** (never directly on production first), then verify all application tests and row counts.
5. Take a pre-migration Cloud SQL backup / `pg_dump` snapshot (Section 3), then apply the reviewed migration to production:
   ```bash
   npm run db:migrate
   ```
6. Preserve all existing `OFFICIAL_INGESTION` prices, `complaints`, `watchlists`, `users`, and pinned active `service_sessions` records.

---

## 3. Automated Backups & Point-in-Time Recovery (Cloud SQL)
- **Cloud SQL Automated Daily Backups**: Keep automated backups enabled in GCP Console (`asia-southeast1`) with minimum 7-day retention and transaction log retention (PITR) enabled for accidental write recovery.
- **Pre-Release Logical Snapshot (`pg_dump`)**:
  ```bash
  PGPASSWORD="$SQL_ADMIN_PASSWORD" pg_dump \
    --host="$SQL_HOST" \
    --port="${SQL_PORT:-5432}" \
    --username="$SQL_ADMIN_USER" \
    --format=custom \
    --no-owner \
    --file="mandisaathi_backup_$(date +%Y%m%d_%H%M%S).dump" \
    "$SQL_DB_NAME"
  ```

---

## 4. Restore Procedure (`pg_restore`)
1. Provision a clean target PostgreSQL database or recovery Cloud SQL clone.
2. Restore the full custom dump (or run `npm run db:migrate` followed by data restore):
   ```bash
   PGPASSWORD="$SQL_ADMIN_PASSWORD" pg_restore \
     --host="$SQL_HOST" \
     --port="${SQL_PORT:-5432}" \
     --username="$SQL_ADMIN_USER" \
     --dbname="$SQL_DB_NAME" \
     --clean \
     --if-exists \
     mandisaathi_backup_YYYYMMDD_HHMMSS.dump
   ```
3. Verify record counts post-restore:
   ```sql
   SELECT provenance_type, COUNT(*) FROM price_records GROUP BY provenance_type;
   SELECT COUNT(*) FROM complaints;
   SELECT COUNT(*) FROM service_sessions;
   SELECT MAX(completed_at) FROM ingestion_runs WHERE status IN ('SUCCESS', 'PARTIAL_SUCCESS');
   ```

---

## 5. Data Retention & Privacy Deletion Policies
- **Grievances**: `complaints` carry `retention_expires_at` (`created_at + 365 days`, configurable via `GRIEVANCE_RETENTION_DAYS`). Complainants can self-delete via `DELETE /api/v1/complaints/:ref` using `X-Tracking-Token`.
- **Citizen Service Sessions & Case Files**: `service_sessions` and `service_case_files` carry `retention_expires_at` (`SERVICE_SESSION_RETENTION_DAYS`, default `90`) and `service_audit_events` carry `retention_expires_at` (`SERVICE_AUDIT_RETENTION_DAYS`, default `180`). Citizens can revoke credentials (`POST /api/v1/service/sessions/:id/revoke`) or permanently erase their session & dossier (`DELETE /api/v1/service/sessions/:id`).
- Raw speech audio buffers are processed transiently in RAM and **never persisted** to PostgreSQL or disk by default.
- Periodic retention purge queries:
  ```sql
  DELETE FROM complaints WHERE retention_expires_at <= NOW();
  DELETE FROM service_sessions WHERE retention_expires_at <= NOW();
  DELETE FROM service_idempotency_keys WHERE expires_at <= NOW();
  DELETE FROM service_audit_events WHERE retention_expires_at <= NOW();
  ```
