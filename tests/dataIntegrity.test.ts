import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../server/app.ts';
import { marketRepository } from '../server/repositories/marketRepository.ts';
import { COMMODITIES, DEMO_REFERENCE_PRICES, MANDIS } from '../server/seedData.ts';

describe('Agricultural Data Provenance & Integrity', () => {
  it('marks every seed demo record explicitly as DEMO_REFERENCE and unverified', () => {
    expect(COMMODITIES.length).toBeGreaterThanOrEqual(40);
    expect(MANDIS.length).toBeGreaterThanOrEqual(100);
    expect(DEMO_REFERENCE_PRICES.length).toBeGreaterThan(0);

    for (const row of DEMO_REFERENCE_PRICES) {
      expect(row.provenanceType).toBe('DEMO_REFERENCE');
      expect(row.verified).toBe(false);
      expect(row.minPrice).toBeLessThanOrEqual(row.modalPrice);
      expect(row.modalPrice).toBeLessThanOrEqual(row.maxPrice);
      expect(row.arrivalQuantity).toBeNull();
    }
  });

  it('contains zero synthetic price-variation or random fabrication formulas in seedData.ts', () => {
    const seedPath = path.resolve(process.cwd(), 'server/seedData.ts');
    const source = fs.readFileSync(seedPath, 'utf8');
    expect(source).not.toMatch(/Math\.random\s*\(/);
    expect(source).not.toContain('SEEDED_BASELINE');
    expect(source).not.toContain('DEMO_BENCHMARK');
  });

  it('excludes DEMO_REFERENCE rows from GET /api/v1/prices by default and includes them only on explicit opt-in', async () => {
    const app = createApp();

    const defaultRes = await request(app).get('/api/v1/prices');
    expect(defaultRes.status).toBe(200);
    expect(Array.isArray(defaultRes.body)).toBe(true);
    expect(
      defaultRes.body.some((r: { provenanceType?: string }) => r.provenanceType === 'DEMO_REFERENCE'),
    ).toBe(false);

    const optInRes = await request(app).get('/api/v1/prices?includeDemo=true');
    expect(optInRes.status).toBe(200);
    expect(optInRes.body.length).toBeGreaterThan(0);
    expect(
      optInRes.body.every((r: { provenanceType?: string }) => r.provenanceType === 'DEMO_REFERENCE'),
    ).toBe(true);
  });

  it('returns ingested OFFICIAL_INGESTION rows by default while still isolating DEMO_REFERENCE', async () => {
    await marketRepository.upsertOfficialPriceRecords([
      {
        id: 9001,
        commodityCode: 'WHEAT',
        commodityNameEn: 'Wheat',
        commodityNameHi: 'गेहूं',
        commodityNamePa: 'ਕਣਕ',
        mandiCode: 'KHANNA_PB',
        mandiNameEn: 'Khanna Grain Market',
        mandiNameHi: 'खन्ना अनाज मंडी',
        mandiNamePa: 'ਖੰਨਾ ਅਨਾਜ ਮੰਡੀ',
        state: 'Punjab',
        district: 'Ludhiana',
        minPrice: 2425,
        maxPrice: 2510,
        modalPrice: 2465,
        priceDate: '2026-12-15',
        arrivalQuantity: 420,
        unit: 'QUINTAL',
        dataSource: 'Agmarknet / data.gov.in',
        sourceUrl: 'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070',
        variety: 'HD-3086',
        provenanceType: 'OFFICIAL_INGESTION',
        verified: true,
        ingestedAt: new Date().toISOString(),
      },
    ]);

    const app = createApp();
    const res = await request(app).get('/api/v1/prices?commodityCode=WHEAT');
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThanOrEqual(1);
    expect(res.body.every((r: { provenanceType: string }) => r.provenanceType !== 'DEMO_REFERENCE')).toBe(true);
    expect(res.body[0].provenanceType).toBe('OFFICIAL_INGESTION');
    expect(res.body[0].verified).toBe(true);
  });
});
