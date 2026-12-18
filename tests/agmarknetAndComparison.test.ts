import { describe, expect, it } from 'vitest';
import {
  normalizePriceUnit,
  parseAgmarknetDate,
  validateAndNormalizeAgmarknetRow,
} from '../server/integrations/agmarknetClient.ts';
import { marketRepository } from '../server/repositories/marketRepository.ts';
import { calculateSellingReturn, compareMarkets } from '../server/services/comparisonService.ts';
import { buildVoiceResponse } from '../server/services/voiceService.ts';

describe('Agmarknet Validation, Canonical Comparison & Calculator', () => {
  it('parses DD/MM/YYYY and YYYY-MM-DD dates while rejecting invalid strings', () => {
    expect(parseAgmarknetDate('15/12/2026')).toBe('2026-12-15');
    expect(parseAgmarknetDate('5-2-2026')).toBe('2026-02-05');
    expect(parseAgmarknetDate('2026-12-15')).toBe('2026-12-15');
    expect(parseAgmarknetDate('31/14/2026')).toBeNull();
    expect(parseAgmarknetDate('')).toBeNull();
  });

  it('normalizes price units accurately across Quintal, Kg, and Tonne', () => {
    expect(normalizePriceUnit('Quintal')).toBe('QUINTAL');
    expect(normalizePriceUnit('kg')).toBe('KG');
    expect(normalizePriceUnit('Kilogram')).toBe('KG');
    expect(normalizePriceUnit('MT')).toBe('TONNE');
    expect(normalizePriceUnit('Tonne')).toBe('TONNE');
  });

  it('validates Agmarknet price order invariant (min <= modal <= max) and rejects corrupt rows', () => {
    const valid = validateAndNormalizeAgmarknetRow({
      state: 'Punjab',
      district: 'Ludhiana',
      market: 'Khanna',
      commodity: 'Wheat',
      variety: 'HD-3086',
      arrival_date: '15/12/2026',
      min_price: '2425',
      modal_price: '2480',
      max_price: '2520',
      arrival_quantity: '350',
      unit: 'Quintal',
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.record.priceDate).toBe('2026-12-15');
      expect(valid.record.modalPrice).toBe(2480);
      expect(valid.record.unit).toBe('QUINTAL');
    }

    const inverted = validateAndNormalizeAgmarknetRow({
      state: 'Punjab',
      district: 'Ludhiana',
      market: 'Khanna',
      commodity: 'Wheat',
      arrival_date: '15/12/2026',
      min_price: '2600',
      modal_price: '2480',
      max_price: '2520',
    });
    expect(inverted.ok).toBe(false);

    const missingDate = validateAndNormalizeAgmarknetRow({
      state: 'Punjab',
      market: 'Khanna',
      commodity: 'Wheat',
      modal_price: '2480',
    });
    expect(missingDate.ok).toBe(false);
  });

  it('computes configurable farmer selling returns without fixed 50-qtl assumptions', () => {
    const res = calculateSellingReturn({
      quantityQtl: 25,
      distanceKm: 60,
      transportRatePerKm: 18,
      loadingPerQtl: 15,
      unloadingPerQtl: 15,
      marketFeePercent: 2,
      estimatedSellingPricePerQtl: 2500,
      comparisonPricePerQtl: 2400,
    });

    expect(res.grossSellingAmount).toBe(62500);
    expect(res.freightExpense).toBe(1080); // 60 km * 18/km
    expect(res.handlingExpense).toBe(750); // 25 * (15 + 15)
    expect(res.marketChargesExpense).toBe(1250); // 2% of 62500
    expect(res.totalEstimatedExpenses).toBe(3080);
    expect(res.estimatedNetSellingReturn).toBe(59420);
    expect(res.disclaimer.toLowerCase()).toContain('non-guaranteed');
  });

  it('compares only compatible commodity+variety+date+unit records and lists omitted mandis explicitly', async () => {
    await marketRepository.upsertOfficialPriceRecords([
      {
        id: 9101,
        commodityCode: 'ONION',
        commodityNameEn: 'Onion',
        commodityNameHi: 'प्याज',
        commodityNamePa: 'ਪਿਆਜ਼',
        mandiCode: 'LASALGAON_MH',
        mandiNameEn: 'Lasalgaon Onion APMC',
        mandiNameHi: 'लासलगांव प्याज मंडी',
        mandiNamePa: 'ਲਾਸਲਗਾਓਂ ਪਿਆਜ਼ ਮੰਡੀ',
        state: 'Maharashtra',
        district: 'Nashik',
        minPrice: 1800,
        maxPrice: 2350,
        modalPrice: 2150,
        priceDate: '2026-12-15',
        arrivalQuantity: 1100,
        unit: 'QUINTAL',
        dataSource: 'Agmarknet / data.gov.in',
        sourceUrl: 'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070',
        variety: 'Red',
        provenanceType: 'OFFICIAL_INGESTION',
        verified: true,
        ingestedAt: new Date().toISOString(),
      },
      {
        id: 9102,
        commodityCode: 'ONION',
        commodityNameEn: 'Onion',
        commodityNameHi: 'प्याज',
        commodityNamePa: 'ਪਿਆਜ਼',
        mandiCode: 'AZADPUR_DL',
        mandiNameEn: 'Azadpur Wholesale Mandi',
        mandiNameHi: 'आजादपुर थोक मंडी',
        mandiNamePa: 'ਆਜ਼ਾਦਪੁਰ ਥੋਕ ਮੰਡੀ',
        state: 'Delhi',
        district: 'North Delhi',
        minPrice: 2200,
        maxPrice: 2650,
        modalPrice: 2450,
        priceDate: '2026-12-15',
        arrivalQuantity: 850,
        unit: 'QUINTAL',
        dataSource: 'Agmarknet / data.gov.in',
        sourceUrl: 'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070',
        variety: 'Red',
        provenanceType: 'OFFICIAL_INGESTION',
        verified: true,
        ingestedAt: new Date().toISOString(),
      },
      {
        id: 9103,
        commodityCode: 'ONION',
        commodityNameEn: 'Onion',
        commodityNameHi: 'प्याज',
        commodityNamePa: 'ਪਿਆਜ਼',
        mandiCode: 'INDORE_MP',
        mandiNameEn: 'Indore Krishi Upaj Mandi',
        mandiNameHi: 'इंदौर कृषि उपज मंडी',
        mandiNamePa: 'ਇੰਦੌਰ ਮੰਡੀ',
        state: 'Madhya Pradesh',
        district: 'Indore',
        minPrice: 1700,
        maxPrice: 2100,
        modalPrice: 1950,
        priceDate: '2026-12-14', // Older reporting date -> must be omitted rather than mixed
        arrivalQuantity: 500,
        unit: 'QUINTAL',
        dataSource: 'Agmarknet / data.gov.in',
        sourceUrl: 'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070',
        variety: 'Red',
        provenanceType: 'OFFICIAL_INGESTION',
        verified: true,
        ingestedAt: new Date().toISOString(),
      },
    ]);

    const cmp = await compareMarkets({
      commodityCode: 'ONION',
      mandiCodes: ['LASALGAON_MH', 'AZADPUR_DL', 'INDORE_MP'],
    });
    expect(cmp).not.toBeNull();
    expect(cmp!.commonDate).toBe('2026-12-15');
    expect(cmp!.commonVariety).toBe('Red');
    expect(cmp!.records.map((r) => r.mandiCode)).toEqual(['AZADPUR_DL', 'LASALGAON_MH']);
    expect(cmp!.omittedMandis.some((m) => m.mandiCode === 'INDORE_MP')).toBe(true);
  });

  it('voice NLU requests clarification for ambiguous queries and preserves requested location filters', async () => {
    const ambiguous = await buildVoiceResponse('नमस्ते कैसे हो', 'hi');
    expect(ambiguous.intent).toBe('CLARIFICATION_REQUIRED');
    expect(ambiguous.clarificationNeeded).toBe(true);
    expect(ambiguous.priceRecords).toEqual([]);

    const missingLoc = await buildVoiceResponse('What is the price of Cumin in Unjha?', 'en');
    expect(missingLoc.intent).toBe('PRICE_INQUIRY');
    expect(missingLoc.requestedLocationUnavailable).toBe(true);
    expect(missingLoc.priceRecords).toEqual([]);
  });

  it('prevents substring false matches ("price"->"rice", "Jeera Mandi"->"Cumin") and supports inflected & multi-crop queries', async () => {
    const onionPrice = await buildVoiceResponse('What is the price of onions?', 'en');
    expect(onionPrice.extractedEntities.commodity).toBe('ONION');
    expect(onionPrice.extractedEntities.commodity).not.toContain('PADDY');

    const jeeraInJeeraMandi = await buildVoiceResponse('What is the price of jeera in Jeera Mandi Jodhpur?', 'en');
    expect(jeeraInJeeraMandi.extractedEntities.commodity).toBe('CUMIN');
    expect(jeeraInJeeraMandi.extractedEntities.mandi).toBe('Jodhpur');

    const wheatInJeeraMandi = await buildVoiceResponse('What is the price of wheat in Jeera Mandi Jodhpur?', 'en');
    expect(wheatInJeeraMandi.extractedEntities.commodity).toBe('WHEAT');
    expect(wheatInJeeraMandi.extractedEntities.mandi).toBe('Jodhpur');

    const hindiInflected = await buildVoiceResponse('जोधपुर में जीरे का भाव बताओ', 'hi');
    expect(hindiInflected.extractedEntities.commodity).toBe('CUMIN');
    expect(hindiInflected.extractedEntities.mandi).toBe('Jodhpur');

    const multiCrop = await buildVoiceResponse('What is the price of Wheat and Mustard?', 'en');
    expect(multiCrop.intent).toBe('MULTI_COMMODITY_PRICE_INQUIRY');
    expect(multiCrop.extractedEntities.commodity).toContain('WHEAT');
    expect(multiCrop.extractedEntities.commodity).toContain('MUSTARD');
  });
});
