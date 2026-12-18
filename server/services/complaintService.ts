import crypto from 'node:crypto';
import { and, desc, eq, gt } from 'drizzle-orm';
import { db, isDatabaseConfigured } from '../../src/db/index.ts';
import {
  complaintStatusHistory as complaintHistoryTable,
  complaints as complaintsTable,
} from '../../src/db/schema.ts';
import { ENV } from '../config/env.ts';
import { hashSha256, maskPhoneNumber } from '../middleware/security.ts';
import { marketRepository } from '../repositories/marketRepository.ts';
import type { ComplaintDto, ComplaintStatusHistoryDto } from '../types.ts';

export const ALLOWED_COMPLAINT_STATUSES = ['RECORDED', 'UNDER_REVIEW', 'ACKNOWLEDGED', 'CLOSED'] as const;
export type ComplaintStatus = (typeof ALLOWED_COMPLAINT_STATUSES)[number];

export const GRIEVANCE_LEGAL_DISCLOSURE =
  'MandiSaathi complaint references are internal to this platform for farmer recordkeeping and transparency only. This is NOT an official government grievance portal (CPGRAMS/APMC statutory tribunal) and does not guarantee statutory action.';

export const GRIEVANCE_RETENTION_NOTICE = `Complaint records are retained for ${ENV.GRIEVANCE_RETENTION_DAYS} days and can be erased anytime using your Reference Number + Tracking Token.`;

// Fallback memory store solely when SQL_HOST is absent (offline unit test isolation)
interface MemoryComplaintRecord extends ComplaintDto {
  trackingTokenHash: string;
  submissionFingerprint: string;
  rawFarmerPhone: string | null;
  history: ComplaintStatusHistoryDto[];
}
const memoryComplaints: MemoryComplaintRecord[] = [];
let nextMemId = 1;
let nextMemHistoryId = 1;

function computeFingerprint(input: {
  category: string;
  description: string;
  state: string;
  district: string;
  mandiCode: string | null;
}): string {
  const normalized = [
    input.category.trim().toUpperCase(),
    input.description.trim().toLowerCase().replace(/\s+/g, ' '),
    input.state.trim().toLowerCase(),
    input.district.trim().toLowerCase(),
    (input.mandiCode || '').trim().toUpperCase(),
  ].join('|');
  return hashSha256(normalized);
}

function toDto(row: {
  id: number;
  referenceNumber: string;
  category: string;
  description: string;
  state: string;
  district: string;
  mandiCode: string | null;
  mandiName: string | null;
  farmerName: string | null;
  farmerPhone: string | null;
  status: string;
  retentionExpiresAt: Date | string;
  createdAt: Date | string;
  updatedAt: Date | string;
  trackingToken?: string;
  history?: ComplaintStatusHistoryDto[];
  includeRawPii?: boolean;
}): ComplaintDto {
  return {
    id: row.id,
    referenceNumber: row.referenceNumber,
    ...(row.trackingToken ? { trackingToken: row.trackingToken } : {}),
    category: row.category,
    description: row.description,
    state: row.state,
    district: row.district,
    mandiCode: row.mandiCode,
    mandiName: row.mandiName,
    farmerName: row.farmerName,
    farmerPhone: row.includeRawPii ? row.farmerPhone : maskPhoneNumber(row.farmerPhone),
    status: row.status,
    retentionExpiresAt:
      row.retentionExpiresAt instanceof Date ? row.retentionExpiresAt.toISOString() : row.retentionExpiresAt,
    retentionPolicyNotice: GRIEVANCE_RETENTION_NOTICE,
    legalDisclosure: GRIEVANCE_LEGAL_DISCLOSURE,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
    ...(row.history ? { history: row.history } : {}),
  };
}

export const complaintService = {
  async createComplaint(input: {
    category: string;
    description: string;
    state: string;
    district: string;
    mandiCode?: string | null;
    farmerName?: string | null;
    farmerPhone?: string | null;
  }): Promise<{ ok: true; complaint: ComplaintDto } | { ok: false; status: number; message: string }> {
    const category = input.category.trim().slice(0, 80);
    const description = input.description.trim();
    const state = input.state.trim().slice(0, 80);
    const district = input.district.trim().slice(0, 80);
    const mandiCode = input.mandiCode ? input.mandiCode.trim().toUpperCase().slice(0, 40) : null;
    const farmerName = input.farmerName ? input.farmerName.trim().slice(0, 120) : null;
    const farmerPhone = input.farmerPhone ? input.farmerPhone.trim().slice(0, 20) : null;

    const fingerprint = computeFingerprint({ category, description, state, district, mandiCode });
    const duplicateCutoff = new Date(Date.now() - 15 * 60 * 1000);
    const retentionExpiresAt = new Date(Date.now() + ENV.GRIEVANCE_RETENTION_DAYS * 24 * 60 * 60 * 1000);

    const mandi = mandiCode ? await marketRepository.getMandiByCode(mandiCode) : null;
    const mandiName = mandi ? mandi.nameEn : mandiCode;

    const year = new Date().getFullYear();
    const referenceNumber = `MS-${year}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const rawTrackingToken = crypto.randomBytes(20).toString('hex');
    const trackingTokenHash = hashSha256(rawTrackingToken);

    if (isDatabaseConfigured()) {
      const recentDup = await db
        .select({ id: complaintsTable.id, referenceNumber: complaintsTable.referenceNumber })
        .from(complaintsTable)
        .where(
          and(
            eq(complaintsTable.submissionFingerprint, fingerprint),
            gt(complaintsTable.createdAt, duplicateCutoff),
          ),
        )
        .limit(1);

      if (recentDup.length > 0) {
        return {
          ok: false,
          status: 409,
          message: `Duplicate submission detected within 15 minutes (existing internal reference: ${recentDup[0]!.referenceNumber}).`,
        };
      }

      const created = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(complaintsTable)
          .values({
            referenceNumber,
            trackingTokenHash,
            submissionFingerprint: fingerprint,
            category,
            description,
            state,
            district,
            mandiCode,
            mandiName,
            farmerName,
            farmerPhone,
            status: 'RECORDED',
            retentionExpiresAt,
          })
          .returning();

        const [hist] = await tx
          .insert(complaintHistoryTable)
          .values({
            complaintId: row!.id,
            previousStatus: null,
            newStatus: 'RECORDED',
            note: 'Complaint recorded in MandiSaathi internal ledger (not a government statutory portal filing).',
            changedBy: 'FARMER_SUBMISSION',
          })
          .returning();

        return { row: row!, hist: hist! };
      });

      return {
        ok: true,
        complaint: toDto({
          ...created.row,
          trackingToken: rawTrackingToken,
          history: [
            {
              id: created.hist.id,
              previousStatus: created.hist.previousStatus,
              newStatus: created.hist.newStatus,
              note: created.hist.note,
              changedBy: created.hist.changedBy,
              createdAt: created.hist.createdAt.toISOString(),
            },
          ],
        }),
      };
    }

    // Memory fallback for unit tests without SQL_HOST
    const dupMem = memoryComplaints.find(
      (c) => c.submissionFingerprint === fingerprint && new Date(c.createdAt) > duplicateCutoff,
    );
    if (dupMem) {
      return {
        ok: false,
        status: 409,
        message: `Duplicate submission detected within 15 minutes (existing internal reference: ${dupMem.referenceNumber}).`,
      };
    }

    const nowIso = new Date().toISOString();
    const initialHistory: ComplaintStatusHistoryDto = {
      id: nextMemHistoryId++,
      previousStatus: null,
      newStatus: 'RECORDED',
      note: 'Complaint recorded in MandiSaathi internal ledger.',
      changedBy: 'FARMER_SUBMISSION',
      createdAt: nowIso,
    };
    const record: MemoryComplaintRecord = {
      id: nextMemId++,
      referenceNumber,
      trackingTokenHash,
      submissionFingerprint: fingerprint,
      category,
      description,
      state,
      district,
      mandiCode,
      mandiName,
      farmerName,
      farmerPhone: maskPhoneNumber(farmerPhone),
      rawFarmerPhone: farmerPhone,
      status: 'RECORDED',
      retentionExpiresAt: retentionExpiresAt.toISOString(),
      retentionPolicyNotice: GRIEVANCE_RETENTION_NOTICE,
      legalDisclosure: GRIEVANCE_LEGAL_DISCLOSURE,
      createdAt: nowIso,
      updatedAt: nowIso,
      history: [initialHistory],
    };
    memoryComplaints.unshift(record);
    return {
      ok: true,
      complaint: {
        ...record,
        trackingToken: rawTrackingToken,
      },
    };
  },

  async listAllAdmin(): Promise<ComplaintDto[]> {
    if (isDatabaseConfigured()) {
      const rows = await db
        .select()
        .from(complaintsTable)
        .orderBy(desc(complaintsTable.createdAt))
        .limit(200);
      return rows.map((r) => toDto({ ...r, includeRawPii: true }));
    }
    return memoryComplaints.map((c) => toDto({ ...c, farmerPhone: c.rawFarmerPhone, includeRawPii: true }));
  },

  async getByReference(
    referenceNumber: string,
    opts: { isAdmin: boolean; trackingToken?: string },
  ): Promise<ComplaintDto | null> {
    const tokenHash = opts.trackingToken ? hashSha256(opts.trackingToken) : null;

    if (isDatabaseConfigured()) {
      const [found] = await db
        .select()
        .from(complaintsTable)
        .where(eq(complaintsTable.referenceNumber, referenceNumber))
        .limit(1);
      if (!found) return null;
      if (!opts.isAdmin && found.trackingTokenHash !== tokenHash) return null;

      const histRows = await db
        .select()
        .from(complaintHistoryTable)
        .where(eq(complaintHistoryTable.complaintId, found.id))
        .orderBy(desc(complaintHistoryTable.createdAt));

      return toDto({
        ...found,
        includeRawPii: opts.isAdmin,
        history: histRows.map((h) => ({
          id: h.id,
          previousStatus: h.previousStatus,
          newStatus: h.newStatus,
          note: h.note,
          changedBy: h.changedBy,
          createdAt: h.createdAt.toISOString(),
        })),
      });
    }

    const mem = memoryComplaints.find((c) => c.referenceNumber === referenceNumber);
    if (!mem) return null;
    if (!opts.isAdmin && mem.trackingTokenHash !== tokenHash) return null;
    return toDto({
      ...mem,
      farmerPhone: mem.rawFarmerPhone,
      includeRawPii: opts.isAdmin,
      history: mem.history,
    });
  },

  async updateStatusAdmin(
    referenceNumber: string,
    nextStatus: ComplaintStatus,
    note: string,
    changedBy: string,
  ): Promise<ComplaintDto | null> {
    if (isDatabaseConfigured()) {
      const [existing] = await db
        .select()
        .from(complaintsTable)
        .where(eq(complaintsTable.referenceNumber, referenceNumber))
        .limit(1);
      if (!existing) return null;

      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(complaintsTable)
          .set({ status: nextStatus, updatedAt: new Date() })
          .where(eq(complaintsTable.id, existing.id))
          .returning();

        await tx.insert(complaintHistoryTable).values({
          complaintId: existing.id,
          previousStatus: existing.status,
          newStatus: nextStatus,
          note: note.trim().slice(0, 500),
          changedBy,
        });

        return row!;
      });

      return this.getByReference(updated.referenceNumber, { isAdmin: true });
    }

    const mem = memoryComplaints.find((c) => c.referenceNumber === referenceNumber);
    if (!mem) return null;
    const prev = mem.status;
    mem.status = nextStatus;
    mem.updatedAt = new Date().toISOString();
    mem.history.unshift({
      id: nextMemHistoryId++,
      previousStatus: prev,
      newStatus: nextStatus,
      note: note.trim().slice(0, 500),
      changedBy,
      createdAt: mem.updatedAt,
    });
    return toDto({ ...mem, farmerPhone: mem.rawFarmerPhone, includeRawPii: true, history: mem.history });
  },

  async deleteComplaint(
    referenceNumber: string,
    opts: { isAdmin: boolean; trackingToken?: string },
  ): Promise<boolean> {
    const tokenHash = opts.trackingToken ? hashSha256(opts.trackingToken) : null;

    if (isDatabaseConfigured()) {
      const [found] = await db
        .select({ id: complaintsTable.id, trackingTokenHash: complaintsTable.trackingTokenHash })
        .from(complaintsTable)
        .where(eq(complaintsTable.referenceNumber, referenceNumber))
        .limit(1);
      if (!found) return false;
      if (!opts.isAdmin && found.trackingTokenHash !== tokenHash) return false;
      await db.delete(complaintsTable).where(eq(complaintsTable.id, found.id));
      return true;
    }

    const idx = memoryComplaints.findIndex((c) => c.referenceNumber === referenceNumber);
    if (idx === -1) return false;
    if (!opts.isAdmin && memoryComplaints[idx]!.trackingTokenHash !== tokenHash) return false;
    memoryComplaints.splice(idx, 1);
    return true;
  },
};
