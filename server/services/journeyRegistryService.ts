import { and, desc, eq } from 'drizzle-orm';
import { db, isDatabaseConfigured } from '../../src/db/index.ts';
import {
  serviceJourneys,
  serviceKnowledgePacks,
} from '../../src/db/schema.ts';
import {
  DEV_FARMER_PROCUREMENT_CONFIG,
  DEV_JOURNEY_CODE,
  DEV_JOURNEY_VERSION,
  DEV_PACK_VERSION,
  computeDevPackManifestSha,
} from '../../src/db/seedServiceJourneys.ts';
import { ENV } from '../config/env.ts';
import {
  JourneyConfigSchema,
  type JourneyConfig,
  type LifecycleStatus,
  type PackScope,
} from '../types/serviceTypes.ts';

export interface JourneyRecord {
  id: number;
  journeyCode: string;
  version: string;
  packScope: PackScope;
  lifecycleStatus: LifecycleStatus;
  isPubliclyDiscoverable: boolean;
  titleEn: string;
  titleHi: string;
  titlePa: string | null;
  descriptionEn: string;
  descriptionHi: string;
  ruleVersion: string;
  configJson: JourneyConfig;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
}

const VALID_LIFECYCLE_TRANSITIONS: Record<LifecycleStatus, LifecycleStatus[]> = {
  DRAFT: ['REVIEWED', 'RETIRED'],
  REVIEWED: ['APPROVED_PUBLISHED', 'DRAFT', 'RETIRED'],
  APPROVED_PUBLISHED: ['RETIRED'],
  RETIRED: [],
};

// Isolated in-memory store used only when SQL database is unconfigured (e.g. Vitest or offline preview)
const memoryJourneys = new Map<string, JourneyRecord>();
let nextMemoryJourneyId = 1;
let seededMemoryDev = false;

function journeyKey(code: string, version: string): string {
  return `${code}::${version}`;
}

export function ensureDevJourneyInMemory() {
  if (seededMemoryDev) return;
  seededMemoryDev = true;

  const key = journeyKey(DEV_JOURNEY_CODE, DEV_JOURNEY_VERSION);
  if (!memoryJourneys.has(key)) {
    memoryJourneys.set(key, {
      id: nextMemoryJourneyId++,
      journeyCode: DEV_JOURNEY_CODE,
      version: DEV_JOURNEY_VERSION,
      packScope: 'DEVELOPMENT_DEMO',
      lifecycleStatus: 'APPROVED_PUBLISHED',
      isPubliclyDiscoverable: false,
      titleEn: 'Farmer Seasonal Crop Procurement Readiness (Dev Demo)',
      titleHi: 'किसान फसल खरीद पंजीकरण तैयारी (डेमो)',
      titlePa: 'ਕਿਸਾਨ ਫ਼ਸਲ ਖਰੀਦ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਤਿਆਰੀ (ਡੈਮੋ)',
      descriptionEn: DEV_FARMER_PROCUREMENT_CONFIG.disclaimerEn,
      descriptionHi: DEV_FARMER_PROCUREMENT_CONFIG.disclaimerHi,
      ruleVersion: DEV_FARMER_PROCUREMENT_CONFIG.ruleVersion,
      configJson: DEV_FARMER_PROCUREMENT_CONFIG,
      approvedBy: 'SYSTEM_DEV_SEED',
      approvedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    });
  }
}

export function resetMemoryJourneysForTests() {
  memoryJourneys.clear();
  nextMemoryJourneyId = 1;
  seededMemoryDev = false;
}

export function validateJourneyConfig(raw: unknown): {
  ok: boolean;
  data?: JourneyConfig;
  errors?: string[];
} {
  const parsed = JourneyConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`),
    };
  }
  return { ok: true, data: parsed.data };
}

export function canTransitionLifecycle(current: LifecycleStatus, next: LifecycleStatus): boolean {
  return VALID_LIFECYCLE_TRANSITIONS[current]?.includes(next) ?? false;
}

export class JourneyRegistryService {
  async ensureDevSeed(): Promise<void> {
    if (!ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY) {
      return;
    }

    if (!isDatabaseConfigured()) {
      ensureDevJourneyInMemory();
      return;
    }

    await db
      .insert(serviceJourneys)
      .values({
        journeyCode: DEV_JOURNEY_CODE,
        version: DEV_JOURNEY_VERSION,
        packScope: 'DEVELOPMENT_DEMO',
        lifecycleStatus: 'APPROVED_PUBLISHED',
        isPubliclyDiscoverable: false,
        titleEn: 'Farmer Seasonal Crop Procurement Readiness (Dev Demo)',
        titleHi: 'किसान फसल खरीद पंजीकरण तैयारी (डेमो)',
        titlePa: 'ਕਿਸਾਨ ਫ਼ਸਲ ਖਰੀਦ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਤਿਆਰੀ (ਡੈਮੋ)',
        descriptionEn: DEV_FARMER_PROCUREMENT_CONFIG.disclaimerEn,
        descriptionHi: DEV_FARMER_PROCUREMENT_CONFIG.disclaimerHi,
        ruleVersion: DEV_FARMER_PROCUREMENT_CONFIG.ruleVersion,
        configJson: DEV_FARMER_PROCUREMENT_CONFIG as unknown as Record<string, unknown>,
        approvedBy: 'SYSTEM_DEV_SEED',
        approvedAt: new Date(),
      })
      .onConflictDoNothing();

    await db
      .insert(serviceKnowledgePacks)
      .values({
        journeyCode: DEV_JOURNEY_CODE,
        packVersion: DEV_PACK_VERSION,
        packScope: 'DEVELOPMENT_DEMO',
        lifecycleStatus: 'APPROVED_PUBLISHED',
        isPubliclySearchable: false,
        manifestSha256: computeDevPackManifestSha(),
        approvedBy: 'SYSTEM_DEV_SEED',
        approvedAt: new Date(),
      })
      .onConflictDoNothing();
  }

  async listAvailableJourneys(options?: {
    includeDevDemo?: boolean;
    includeNonPublished?: boolean;
  }): Promise<JourneyRecord[]> {
    const allowDev = options?.includeDevDemo ?? ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY;
    if (allowDev) {
      await this.ensureDevSeed();
    }

    const rows: JourneyRecord[] = isDatabaseConfigured()
      ? (await db.select().from(serviceJourneys).orderBy(desc(serviceJourneys.createdAt))).map((r) => ({
          id: r.id,
          journeyCode: r.journeyCode,
          version: r.version,
          packScope: r.packScope as PackScope,
          lifecycleStatus: r.lifecycleStatus as LifecycleStatus,
          isPubliclyDiscoverable: r.isPubliclyDiscoverable,
          titleEn: r.titleEn,
          titleHi: r.titleHi,
          titlePa: r.titlePa,
          descriptionEn: r.descriptionEn,
          descriptionHi: r.descriptionHi,
          ruleVersion: r.ruleVersion,
          configJson: JourneyConfigSchema.parse(r.configJson),
          approvedBy: r.approvedBy,
          approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
        }))
      : Array.from(memoryJourneys.values());

    return rows.filter((j) => {
      if (!options?.includeNonPublished && j.lifecycleStatus !== 'APPROVED_PUBLISHED') {
        return false;
      }
      if (j.packScope === 'DEVELOPMENT_DEMO' && !allowDev) {
        return false;
      }
      return true;
    });
  }

  async getJourneyByCodeAndVersion(journeyCode: string, version?: string): Promise<JourneyRecord | null> {
    if (journeyCode === DEV_JOURNEY_CODE && ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY) {
      await this.ensureDevSeed();
    }

    const candidates = await this.listAvailableJourneys({
      includeDevDemo: ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY,
      includeNonPublished: false,
    });

    if (version) {
      return candidates.find((j) => j.journeyCode === journeyCode && j.version === version) || null;
    }

    return candidates.find((j) => j.journeyCode === journeyCode) || null;
  }

  async registerDraftJourney(input: {
    config: unknown;
    titleEn: string;
    titleHi: string;
    titlePa?: string;
    descriptionEn: string;
    descriptionHi: string;
    isPubliclyDiscoverable?: boolean;
  }): Promise<{ ok: true; journey: JourneyRecord } | { ok: false; errors: string[] }> {
    const validated = validateJourneyConfig(input.config);
    if (!validated.ok || !validated.data) {
      return { ok: false, errors: validated.errors || ['Invalid journey config'] };
    }
    const cfg = validated.data;

    if (!isDatabaseConfigured()) {
      const key = journeyKey(cfg.journeyCode, cfg.version);
      if (memoryJourneys.has(key)) {
        return {
          ok: false,
          errors: [`Journey version ${cfg.journeyCode}@${cfg.version} already exists and is immutable.`],
        };
      }
      const record: JourneyRecord = {
        id: nextMemoryJourneyId++,
        journeyCode: cfg.journeyCode,
        version: cfg.version,
        packScope: cfg.packScope,
        lifecycleStatus: 'DRAFT',
        isPubliclyDiscoverable: Boolean(input.isPubliclyDiscoverable),
        titleEn: input.titleEn.trim(),
        titleHi: input.titleHi.trim(),
        titlePa: input.titlePa?.trim() || null,
        descriptionEn: input.descriptionEn.trim(),
        descriptionHi: input.descriptionHi.trim(),
        ruleVersion: cfg.ruleVersion,
        configJson: cfg,
        approvedBy: null,
        approvedAt: null,
        createdAt: new Date().toISOString(),
      };
      memoryJourneys.set(key, record);
      return { ok: true, journey: record };
    }

    const existing = await db
      .select({ id: serviceJourneys.id })
      .from(serviceJourneys)
      .where(and(eq(serviceJourneys.journeyCode, cfg.journeyCode), eq(serviceJourneys.version, cfg.version)));

    if (existing.length > 0) {
      return {
        ok: false,
        errors: [`Journey version ${cfg.journeyCode}@${cfg.version} already exists and cannot be overwritten silently.`],
      };
    }

    const [inserted] = await db
      .insert(serviceJourneys)
      .values({
        journeyCode: cfg.journeyCode,
        version: cfg.version,
        packScope: cfg.packScope,
        lifecycleStatus: 'DRAFT',
        isPubliclyDiscoverable: Boolean(input.isPubliclyDiscoverable),
        titleEn: input.titleEn.trim(),
        titleHi: input.titleHi.trim(),
        titlePa: input.titlePa?.trim() || null,
        descriptionEn: input.descriptionEn.trim(),
        descriptionHi: input.descriptionHi.trim(),
        ruleVersion: cfg.ruleVersion,
        configJson: cfg as unknown as Record<string, unknown>,
      })
      .returning();

    return {
      ok: true,
      journey: {
        id: inserted!.id,
        journeyCode: inserted!.journeyCode,
        version: inserted!.version,
        packScope: inserted!.packScope as PackScope,
        lifecycleStatus: inserted!.lifecycleStatus as LifecycleStatus,
        isPubliclyDiscoverable: inserted!.isPubliclyDiscoverable,
        titleEn: inserted!.titleEn,
        titleHi: inserted!.titleHi,
        titlePa: inserted!.titlePa,
        descriptionEn: inserted!.descriptionEn,
        descriptionHi: inserted!.descriptionHi,
        ruleVersion: inserted!.ruleVersion,
        configJson: cfg,
        approvedBy: inserted!.approvedBy,
        approvedAt: inserted!.approvedAt ? inserted!.approvedAt.toISOString() : null,
        createdAt: inserted!.createdAt.toISOString(),
      },
    };
  }

  async transitionLifecycle(
    journeyCode: string,
    version: string,
    nextStatus: LifecycleStatus,
    actor: string,
  ): Promise<{ ok: true; journey: JourneyRecord } | { ok: false; error: string }> {
    if (!isDatabaseConfigured()) {
      const key = journeyKey(journeyCode, version);
      const found = memoryJourneys.get(key);
      if (!found) {
        return { ok: false, error: `Journey ${journeyCode}@${version} not found.` };
      }
      if (!canTransitionLifecycle(found.lifecycleStatus, nextStatus)) {
        return {
          ok: false,
          error: `Illegal lifecycle transition from ${found.lifecycleStatus} to ${nextStatus}.`,
        };
      }
      const updated: JourneyRecord = {
        ...found,
        lifecycleStatus: nextStatus,
        approvedBy: nextStatus === 'APPROVED_PUBLISHED' ? actor : found.approvedBy,
        approvedAt: nextStatus === 'APPROVED_PUBLISHED' ? new Date().toISOString() : found.approvedAt,
      };
      memoryJourneys.set(key, updated);
      return { ok: true, journey: updated };
    }

    const [found] = await db
      .select()
      .from(serviceJourneys)
      .where(and(eq(serviceJourneys.journeyCode, journeyCode), eq(serviceJourneys.version, version)));

    if (!found) {
      return { ok: false, error: `Journey ${journeyCode}@${version} not found.` };
    }

    const current = found.lifecycleStatus as LifecycleStatus;
    if (!canTransitionLifecycle(current, nextStatus)) {
      return { ok: false, error: `Illegal lifecycle transition from ${current} to ${nextStatus}.` };
    }

    const [updated] = await db
      .update(serviceJourneys)
      .set({
        lifecycleStatus: nextStatus,
        ...(nextStatus === 'APPROVED_PUBLISHED' ? { approvedBy: actor, approvedAt: new Date() } : {}),
      })
      .where(eq(serviceJourneys.id, found.id))
      .returning();

    return {
      ok: true,
      journey: {
        id: updated!.id,
        journeyCode: updated!.journeyCode,
        version: updated!.version,
        packScope: updated!.packScope as PackScope,
        lifecycleStatus: updated!.lifecycleStatus as LifecycleStatus,
        isPubliclyDiscoverable: updated!.isPubliclyDiscoverable,
        titleEn: updated!.titleEn,
        titleHi: updated!.titleHi,
        titlePa: updated!.titlePa,
        descriptionEn: updated!.descriptionEn,
        descriptionHi: updated!.descriptionHi,
        ruleVersion: updated!.ruleVersion,
        configJson: JourneyConfigSchema.parse(updated!.configJson),
        approvedBy: updated!.approvedBy,
        approvedAt: updated!.approvedAt ? updated!.approvedAt.toISOString() : null,
        createdAt: updated!.createdAt.toISOString(),
      },
    };
  }
}

export const journeyRegistryService = new JourneyRegistryService();
