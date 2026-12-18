import { marketRepository } from '../repositories/marketRepository.ts';
import type {
  OmittedMandiInfo,
  PriceComparisonResult,
  PriceRecordDto,
  ProvenanceType,
  SellingCalculatorInput,
  SellingCalculatorResult,
} from '../types.ts';

/**
 * Canonical market comparison engine shared across both HTTP comparison routes
 * and the AI voice assistant. Strictly enforces matching commodity, variety,
 * reporting date, unit, and non-demo provenance (OFFICIAL_INGESTION / HISTORICAL_VERIFIED).
 */
export async function compareMarkets(params: {
  commodityCode: string;
  mandiCodes?: string[];
  variety?: string;
  unit?: string;
}): Promise<PriceComparisonResult | null> {
  const commodityCode = params.commodityCode.trim().toUpperCase();
  const commodity = await marketRepository.getCommodityByCode(commodityCode);
  if (!commodity) return null;

  const requestedMandiCodes = Array.isArray(params.mandiCodes)
    ? Array.from(
        new Set(
          params.mandiCodes
            .map((m) => String(m).trim().toUpperCase())
            .filter(Boolean),
        ),
      ).slice(0, 10)
    : [];

  const targetVariety = params.variety?.trim() || '';
  const targetUnit = params.unit?.trim().toUpperCase() || '';

  // Explicitly exclude DEMO_REFERENCE from all production comparisons
  const eligibleRecords = await marketRepository.listPrices({
    commodityCode,
    includeDemo: false,
  });

  const filtered = eligibleRecords.filter((r) => {
    if (r.provenanceType === 'DEMO_REFERENCE') return false;
    if (requestedMandiCodes.length > 0 && !requestedMandiCodes.includes(r.mandiCode)) return false;
    if (targetVariety && r.variety.toLowerCase() !== targetVariety.toLowerCase()) return false;
    if (targetUnit && r.unit.toUpperCase() !== targetUnit) return false;
    return true;
  });

  // Group strictly by (priceDate, variety, unit, provenanceType)
  const groups = new Map<string, Map<string, PriceRecordDto>>();
  for (const rec of filtered) {
    const key = `${rec.priceDate}||${rec.variety}||${rec.unit}||${rec.provenanceType}`;
    if (!groups.has(key)) groups.set(key, new Map());
    const byMandi = groups.get(key)!;
    if (!byMandi.has(rec.mandiCode)) {
      byMandi.set(rec.mandiCode, rec);
    }
  }

  const sortedKeys = Array.from(groups.keys()).sort((a, b) => b.localeCompare(a));
  const specificRequested = requestedMandiCodes.length > 0;
  const requiredCount = specificRequested ? requestedMandiCodes.length : 2;

  let bestKey: string | null = null;
  let bestRecords: PriceRecordDto[] = [];

  for (const key of sortedKeys) {
    const recs = Array.from(groups.get(key)!.values());
    if (recs.length >= requiredCount) {
      bestKey = key;
      bestRecords = recs;
      break;
    }
  }

  // Fallback to largest compatible overlap (>= 2 mandis) if one of selected mandis lacks compatible filing
  if (!bestKey) {
    let maxMatched = 1;
    for (const key of sortedKeys) {
      const recs = Array.from(groups.get(key)!.values());
      if (recs.length > maxMatched) {
        maxMatched = recs.length;
        bestKey = key;
        bestRecords = recs;
      }
    }
  }

  // Compute explicitly omitted mandis with honest diagnostic reasons
  const matchedCodes = new Set(bestRecords.map((r) => r.mandiCode));
  const omittedMandis: OmittedMandiInfo[] = [];

  if (specificRequested) {
    const allMandiCatalog = await marketRepository.listMandis();
    const mandiLookup = new Map(allMandiCatalog.map((m) => [m.code, m.nameEn]));
    for (const reqCode of requestedMandiCodes) {
      if (!matchedCodes.has(reqCode)) {
        const anyForMandi = eligibleRecords.filter((r) => r.mandiCode === reqCode);
        let reason = 'No verified price filing available for this commodity.';
        if (anyForMandi.length > 0) {
          if (targetVariety && !anyForMandi.some((r) => r.variety.toLowerCase() === targetVariety.toLowerCase())) {
            reason = `No filing matching variety "${targetVariety}".`;
          } else if (bestKey) {
            const [cDate, cVar, cUnit] = bestKey.split('||');
            reason = `No compatible filing matching date (${cDate}), variety (${cVar}), and unit (${cUnit}).`;
          }
        }
        omittedMandis.push({
          mandiCode: reqCode,
          mandiName: mandiLookup.get(reqCode) || reqCode,
          reason,
        });
      }
    }
  }

  if (!bestKey || bestRecords.length === 0) {
    return {
      commodity,
      records: [],
      omittedMandis,
      summaryEn: `No compatible verified auction filings found to compare ${commodity.nameEn} across the selected mandis with matching date, variety, and unit.`,
      summaryHi: `${commodity.nameHi} की तुलना के लिए चयनित मंडियों में एक ही तिथि, समान किस्म और समान इकाई के सत्यापित भाव उपलब्ध नहीं हैं।`,
      summaryPa: `${commodity.namePa || commodity.nameEn} ਦੀ ਤੁਲਨਾ ਲਈ ਚੁਣੀਆਂ ਮੰਡੀਆਂ ਵਿੱਚ ਇੱਕੋ ਮਿਤੀ, ਸਮਾਨ ਕਿਸਮ ਅਤੇ ਸਮਾਨ ਇਕਾਈ ਦੇ ਪ੍ਰਮਾਣਿਤ ਭਾਅ ਉਪਲਬਧ ਨਹੀਂ ਹਨ।`,
      commonVariety: null,
      commonDate: null,
      commonUnit: null,
      commonProvenance: null,
    };
  }

  const [commonDate, commonVariety, commonUnit, commonProvenance] = bestKey.split('||');
  const sorted = [...bestRecords].sort((a, b) => b.modalPrice - a.modalPrice);
  const maxRec = sorted[0]!;
  const minRec = sorted[sorted.length - 1]!;
  const spread = maxRec.modalPrice - minRec.modalPrice;
  const unitLabel = commonUnit === 'KG' ? 'kg' : commonUnit === 'TONNE' ? 'tonne' : 'qtl';
  const varNote = commonVariety ? ` (${commonVariety})` : '';
  const omittedNoteEn =
    omittedMandis.length > 0
      ? ` ${omittedMandis.length} requested mandi omitted due to missing same-date/variety/unit filing.`
      : '';
  const omittedNoteHi =
    omittedMandis.length > 0
      ? ` (${omittedMandis.length} चयनित मंडी समान तिथि/किस्म/इकाई रिकॉर्ड न होने के कारण अलग रखी गई।)`
      : '';

  return {
    commodity,
    records: sorted,
    omittedMandis,
    summaryEn: `Verified comparison for ${commodity.nameEn}${varNote} on ${commonDate}: ${maxRec.mandiNameEn} reported modal price ₹${maxRec.modalPrice}/${unitLabel}, compared to ₹${minRec.modalPrice}/${unitLabel} at ${minRec.mandiNameEn} (spread ₹${spread}/${unitLabel}).${omittedNoteEn}`,
    summaryHi: `${commodity.nameHi}${varNote} की सत्यापित तुलना (${commonDate}): ${maxRec.mandiNameHi} में मॉडल भाव ₹${maxRec.modalPrice}/${unitLabel} और ${minRec.mandiNameHi} में ₹${minRec.modalPrice}/${unitLabel} दर्ज हुआ (अंतर: ₹${spread}/${unitLabel})।${omittedNoteHi}`,
    summaryPa: `${commodity.namePa || commodity.nameEn}${varNote} ਦੀ ਪ੍ਰਮਾਣਿਤ ਤੁਲਨਾ (${commonDate}): ${maxRec.mandiNamePa || maxRec.mandiNameEn} ਵਿੱਚ ਮਾਡਲ ਭਾਅ ₹${maxRec.modalPrice}/${unitLabel} ਅਤੇ ${minRec.mandiNamePa || minRec.mandiNameEn} ਵਿੱਚ ₹${minRec.modalPrice}/${unitLabel} ਦਰਜ ਹੋਇਆ।`,
    commonVariety,
    commonDate,
    commonUnit,
    commonProvenance: commonProvenance as ProvenanceType,
  };
}

/**
 * Shared non-guaranteed selling return calculator with full user-configurable expenses
 * (quantity, distance, transport rate, loading/unloading, and APMC mandi charges).
 */
export function calculateSellingReturn(input: SellingCalculatorInput): SellingCalculatorResult {
  const quantityQtl = Math.max(0.1, Math.min(10000, Number(input.quantityQtl) || 0));
  const distanceKm = Math.max(0, Math.min(5000, Number(input.distanceKm) || 0));
  const sellingPrice = Math.max(0, Number(input.estimatedSellingPricePerQtl) || 0);
  const loadingPerQtl = Math.max(0, Number(input.loadingPerQtl) || 0);
  const unloadingPerQtl = Math.max(0, Number(input.unloadingPerQtl) || 0);
  const marketFeePercent = Math.max(0, Math.min(25, Number(input.marketFeePercent) || 0));

  const transportRatePerQtl =
    input.transportRatePerQtl !== undefined && Number.isFinite(Number(input.transportRatePerQtl))
      ? Math.max(0, Number(input.transportRatePerQtl))
      : 0;
  const transportRatePerKm =
    input.transportRatePerKm !== undefined && Number.isFinite(Number(input.transportRatePerKm))
      ? Math.max(0, Number(input.transportRatePerKm))
      : 0;

  const grossSellingAmount = Math.round(quantityQtl * sellingPrice);
  const freightExpense = Math.round(
    transportRatePerKm > 0 ? distanceKm * transportRatePerKm : quantityQtl * transportRatePerQtl,
  );
  const handlingExpense = Math.round(quantityQtl * (loadingPerQtl + unloadingPerQtl));
  const marketChargesExpense = Math.round((grossSellingAmount * marketFeePercent) / 100);
  const totalEstimatedExpenses = freightExpense + handlingExpense + marketChargesExpense;
  const estimatedNetSellingReturn = grossSellingAmount - totalEstimatedExpenses;
  const effectiveNetPerQtl = quantityQtl > 0 ? Math.round(estimatedNetSellingReturn / quantityQtl) : 0;

  let comparisonMandiGrossAmount: number | null = null;
  let estimatedNetDifferenceVsComparison: number | null = null;
  if (
    input.comparisonPricePerQtl !== undefined &&
    Number.isFinite(Number(input.comparisonPricePerQtl)) &&
    Number(input.comparisonPricePerQtl) > 0
  ) {
    comparisonMandiGrossAmount = Math.round(quantityQtl * Number(input.comparisonPricePerQtl));
    const comparisonMarketFee = Math.round((comparisonMandiGrossAmount * marketFeePercent) / 100);
    const comparisonBaselineNet = comparisonMandiGrossAmount - comparisonMarketFee;
    estimatedNetDifferenceVsComparison = estimatedNetSellingReturn - comparisonBaselineNet;
  }

  return {
    quantityQtl,
    distanceKm,
    estimatedSellingPricePerQtl: sellingPrice,
    grossSellingAmount,
    freightExpense,
    handlingExpense,
    marketChargesExpense,
    totalEstimatedExpenses,
    estimatedNetSellingReturn,
    effectiveNetPerQtl,
    comparisonMandiGrossAmount,
    estimatedNetDifferenceVsComparison,
    disclaimer:
      'Estimated selling return for farmer planning only (non-guaranteed). Actual auction bids, FAQ/moisture deductions, and state APMC commission fees vary.',
  };
}
