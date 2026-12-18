export type Language =
  | 'hi'   // हिन्दी (Hindi - hi-IN)
  | 'pa'   // ਪੰਜਾਬੀ (Punjabi - pa-IN)
  | 'en'   // English (Indian English - en-IN)
  | 'mr'   // मराठी (Marathi - mr-IN)
  | 'gu'   // ગુજરાતી (Gujarati - gu-IN)
  | 'bn'   // বাংলা (Bengali - bn-IN)
  | 'te'   // తెలుగు (Telugu - te-IN)
  | 'ta'   // தமிழ் (Tamil - ta-IN)
  | 'kn'   // ಕನ್ನಡ (Kannada - kn-IN)
  | 'ml';  // മലയാളം (Malayalam - ml-IN)

export type ProvenanceType = 'OFFICIAL_INGESTION' | 'HISTORICAL_VERIFIED' | 'DEMO_REFERENCE';

export interface HealthResponse {
  status: 'UP' | 'DOWN' | 'DEGRADED';
  timestamp: string;
  version: string;
  environment: string;
  services: {
    database: {
      status: string;
      connectionStatus?: string;
      type: string;
    };
    gnaniVoice?: {
      status: string;
      prismaStt: string;
      timbreTts: string;
    };
    mandiDataSource?: {
      status: string;
      source: string;
      officialRecordCount?: number;
      lastSuccessfulSyncAt?: string | null;
      catalog?: string;
    };
    weather?: {
      status: string;
      source: string;
    };
    serviceNavigator?: {
      enabled: boolean;
      allowDevDemoJourney: boolean;
      geminiNluConfigured: boolean;
    };
  };
}

export interface Commodity {
  id: number;
  code: string;
  nameEn: string;
  nameHi: string;
  namePa: string | null;
  category: string;
  defaultUnit: string;
  mspPrice?: number | null;
  mspSeason?: string | null;
}

export interface Mandi {
  id: number;
  code: string;
  nameEn: string;
  nameHi: string;
  namePa: string | null;
  state: string;
  district: string;
  latitude: number | null;
  longitude: number | null;
  active: boolean;
}

export interface PriceRecord {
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
  sourceUrl?: string | null;
  variety?: string;
  provenanceType?: ProvenanceType | string;
  verified: boolean;
  ingestedAt?: string;
}

export interface OmittedMandiInfo {
  mandiCode: string;
  mandiName: string;
  reason: string;
}

export interface PriceComparison {
  commodity: Commodity;
  records: PriceRecord[];
  omittedMandis?: OmittedMandiInfo[];
  summaryEn: string;
  summaryHi: string;
  summaryPa: string;
  commonVariety?: string | null;
  commonDate?: string | null;
  commonUnit?: string | null;
  commonProvenance?: ProvenanceType | null;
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

export interface DistrictWeatherPayload {
  district: string;
  state: string;
  latitude: number;
  longitude: number;
  available: boolean;
  stale: boolean;
  source: string;
  sourceUrl: string;
  observedAt: string | null;
  fetchedAt: string;
  temperatureC: number | null;
  tempMinC: number | null;
  tempMaxC: number | null;
  relativeHumidity: number | null;
  rainfallMm: number | null;
  windKmph: number | null;
  weatherCode: number | null;
  conditionLabelEn: string;
  conditionLabelHi: string;
  conditionLabelPa: string;
  forecast: Array<{
    date: string;
    tempMinC: number;
    tempMaxC: number;
    rainfallMm: number;
    weatherCode: number;
  }>;
  errorMessage?: string;
  availableDistricts?: Array<{
    key: string;
    label: string;
    state: string;
  }>;
}

export interface WatchlistState {
  ownerKey?: string;
  savedCrops: string[];
  savedMandis: string[];
  preferredDistrict: string | null;
  alertsEnabled: boolean;
  alertFrequency: 'INSTANT_FILING' | 'DAILY_MORNING';
  percentageChangeThreshold: number;
  notificationPermission: 'default' | 'granted' | 'denied';
  updatedAt: string;
  triggeredNotifications?: NotificationEvent[];
}

export interface NotificationEvent {
  id: number;
  commodityCode: string;
  mandiCode: string | null;
  eventType: 'NEW_FILING' | 'PRICE_THRESHOLD';
  title: string;
  body: string;
  delivered: boolean;
  createdAt: string;
}

export interface LanguageSupportInfo {
  name: string;
  bcp47: string;
  gnaniSttCode: string;
  gnaniTtsSpeaker: string;
  uiCoverage: 'COMPLETE' | 'CORE_LOCALIZED';
  speechSupport: 'CLOUD_STT_TTS' | 'CLOUD_STT_BROWSER_TTS';
}

export interface GovernmentScheme {
  id: number;
  code: string;
  nameEn: string;
  nameHi: string;
  namePa: string | null;
  category: string;
  descriptionEn: string;
  descriptionHi: string;
  descriptionPa: string | null;
  eligibilityEn: string;
  eligibilityHi: string;
  eligibilityPa: string | null;
  documentsEn: string;
  documentsHi: string;
  documentsPa: string | null;
  applicationStepsEn: string;
  applicationStepsHi: string;
  applicationStepsPa: string | null;
  officialUrl: string;
  verifiedDate: string;
  active: boolean;
}

export interface ComplaintRequest {
  category: string;
  description: string;
  state: string;
  district: string;
  mandiCode?: string;
  farmerName?: string;
  farmerPhone?: string;
}

export interface ComplaintStatusHistory {
  id: number;
  previousStatus: string | null;
  newStatus: string;
  note: string;
  changedBy: string;
  createdAt: string;
}

export interface Complaint {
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
  retentionExpiresAt?: string;
  retentionPolicyNotice?: string;
  legalDisclosure?: string;
  createdAt: string;
  updatedAt?: string;
  history?: ComplaintStatusHistory[];
}

export interface VoiceQueryResponse {
  transcript: string;
  detectedLanguage: string;
  intent?: string;
  clarificationNeeded?: boolean;
  clarificationReason?: string;
  extractedEntities?: Record<string, string>;
  priceRecords?: PriceRecord[];
  responseText: string;
  responseTextHi: string;
  responseTextPa: string;
  audioBase64: string | null;
  source?: string;
  reportingDate?: string;
  aiServiceStatus?: string;
  isLiveGnaniConnected: boolean;
  engineNotice: string;
  relatedQueries: string[];
  backendLatencyMs?: number;
  sttLatencyMs?: number;
  statusCode?: number;
  errorCode?: string;
}

export interface IngestionSummary {
  totalFetched: number;
  insertedCount: number;
  updatedCount: number;
  skippedCount: number;
  status: string;
  message: string;
  errorDetails?: string | null;
  timestamp: string;
}

export interface IngestionRun {
  id: number;
  startedAt: string;
  completedAt: string | null;
  status: string;
  totalFetched: number;
  insertedCount: number;
  updatedCount: number;
  skippedCount: number;
  message: string | null;
  errorDetails: string | null;
  sourceUrl?: string | null;
  triggeredBy: string;
}

export interface SyncStatus {
  scheduleEnabled: boolean;
  cron: string;
  zone: string;
  isRunning: boolean;
  upstreamStatus: string;
  officialRecordCount?: number;
  lastSuccessfulSyncAt?: string | null;
  latestRun: IngestionRun | null;
  recentRuns: IngestionRun[];
}

export interface RecentConversation {
  id: string;
  query: string;
  response: string;
  language: string;
  timestamp: string;
}

export interface ApiError {
  status: number;
  error: string;
  message: string;
  path: string;
  timestamp: string;
  validationErrors?: Record<string, string>;
}
