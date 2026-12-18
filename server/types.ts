export type ProvenanceType = 'OFFICIAL_INGESTION' | 'HISTORICAL_VERIFIED' | 'DEMO_REFERENCE';

export interface PriceRecordDto {
  id: number;
  commodityCode: string;
  commodityNameEn: string;
  commodityNameHi: string;
  commodityNamePa: string | null;
  mandiCode: string;
  mandiNameEn: string;
  mandiNameHi: string;
  mandiNamePa: string | null;
  state: string;
  district: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  priceDate: string;
  arrivalQuantity: number | null;
  unit: string;
  dataSource: string;
  sourceUrl: string | null;
  variety: string;
  provenanceType: ProvenanceType;
  verified: boolean;
  ingestedAt?: string;
}

export interface IngestionRunDto {
  id: number;
  startedAt: string;
  completedAt: string | null;
  status: 'SUCCESS' | 'PARTIAL_SUCCESS' | 'FAILED' | 'RUNNING';
  totalFetched: number;
  insertedCount: number;
  updatedCount: number;
  skippedCount: number;
  message: string | null;
  errorDetails: string | null;
  triggeredBy: string;
  sourceUrl: string | null;
}

export interface OmittedMandiInfo {
  mandiCode: string;
  mandiName: string;
  reason: string;
}

export interface PriceComparisonResult {
  commodity: {
    id: number;
    code: string;
    nameEn: string;
    nameHi: string;
    namePa: string | null;
    category: string;
    defaultUnit: string;
    mspPrice: number | null;
    mspSeason: string | null;
  };
  records: PriceRecordDto[];
  omittedMandis: OmittedMandiInfo[];
  summaryEn: string;
  summaryHi: string;
  summaryPa: string;
  commonVariety: string | null;
  commonDate: string | null;
  commonUnit: string | null;
  commonProvenance: ProvenanceType | null;
}

export interface SellingCalculatorInput {
  quantityQtl: number;
  distanceKm: number;
  transportRatePerQtl?: number;
  transportRatePerKm?: number;
  loadingPerQtl: number;
  unloadingPerQtl: number;
  marketFeePercent: number;
  estimatedSellingPricePerQtl: number;
  comparisonPricePerQtl?: number;
}

export interface SellingCalculatorResult {
  quantityQtl: number;
  distanceKm: number;
  estimatedSellingPricePerQtl: number;
  grossSellingAmount: number;
  freightExpense: number;
  handlingExpense: number;
  marketChargesExpense: number;
  totalEstimatedExpenses: number;
  estimatedNetSellingReturn: number;
  effectiveNetPerQtl: number;
  comparisonMandiGrossAmount: number | null;
  estimatedNetDifferenceVsComparison: number | null;
  disclaimer: string;
}

export interface ComplaintStatusHistoryDto {
  id: number;
  previousStatus: string | null;
  newStatus: string;
  note: string;
  changedBy: string;
  createdAt: string;
}

export interface ComplaintDto {
  id: number;
  referenceNumber: string;
  trackingToken?: string;
  category: string;
  description: string;
  state: string;
  district: string;
  mandiCode: string | null;
  mandiName: string | null;
  farmerName: string | null;
  farmerPhone: string | null;
  status: string;
  retentionExpiresAt: string;
  retentionPolicyNotice: string;
  legalDisclosure: string;
  createdAt: string;
  updatedAt: string;
  history?: ComplaintStatusHistoryDto[];
}
