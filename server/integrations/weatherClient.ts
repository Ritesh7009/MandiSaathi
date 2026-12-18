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
}

export interface WeatherDistrictOption {
  key: string;
  label: string;
  state: string;
  latitude: number;
  longitude: number;
}

export const WEATHER_DISTRICTS: WeatherDistrictOption[] = [
  { key: 'Ludhiana', label: 'Ludhiana (Punjab)', state: 'Punjab', latitude: 30.901, longitude: 75.8573 },
  { key: 'Sirsa', label: 'Sirsa (Haryana)', state: 'Haryana', latitude: 29.5349, longitude: 75.0289 },
  { key: 'Karnal', label: 'Karnal (Haryana)', state: 'Haryana', latitude: 29.6857, longitude: 76.9905 },
  { key: 'Bathinda', label: 'Bathinda (Punjab)', state: 'Punjab', latitude: 30.211, longitude: 74.9455 },
  { key: 'Jodhpur', label: 'Jodhpur (Rajasthan)', state: 'Rajasthan', latitude: 26.2389, longitude: 73.0243 },
  { key: 'Unjha', label: 'Unjha / Mehsana (Gujarat)', state: 'Gujarat', latitude: 23.8037, longitude: 72.3905 },
  { key: 'Lasalgaon', label: 'Lasalgaon / Nashik (Maharashtra)', state: 'Maharashtra', latitude: 20.1472, longitude: 74.2269 },
  { key: 'Indore', label: 'Indore (Madhya Pradesh)', state: 'Madhya Pradesh', latitude: 22.7196, longitude: 75.8577 },
  { key: 'Guntur', label: 'Guntur (Andhra Pradesh)', state: 'Andhra Pradesh', latitude: 16.3067, longitude: 80.4365 },
  { key: 'Kolar', label: 'Kolar (Karnataka)', state: 'Karnataka', latitude: 13.1362, longitude: 78.1292 },
  { key: 'Burdwan', label: 'Burdwan (West Bengal)', state: 'West Bengal', latitude: 23.2324, longitude: 87.8615 },
  { key: 'Erode', label: 'Erode (Tamil Nadu)', state: 'Tamil Nadu', latitude: 11.341, longitude: 77.7172 },
];

function describeWmoCode(code: number | null): { en: string; hi: string; pa: string } {
  if (code === null) {
    return {
      en: 'Weather observation unavailable',
      hi: 'मौसम डेटा अनुपलब्ध',
      pa: 'ਮੌਸਮ ਡਾਟਾ ਉਪਲਬਧ ਨਹੀਂ',
    };
  }
  if (code === 0) return { en: 'Clear Sky', hi: 'साफ आसमान', pa: 'ਸਾਫ਼ ਅਸਮਾਨ' };
  if (code <= 3) return { en: 'Partly Cloudy', hi: 'आंशिक बादल', pa: 'ਹਲਕੇ ਬੱਦਲ' };
  if (code === 45 || code === 48) return { en: 'Morning Fog / Mist', hi: 'कोहरा / धुंध', pa: 'ਧੁੰਦ' };
  if (code >= 51 && code <= 67) return { en: 'Light to Moderate Rain', hi: 'हल्की से मध्यम बारिश', pa: 'ਹਲਕੀ ਤੋਂ ਦਰਮਿਆਨੀ ਬਾਰਿਸ਼' };
  if (code >= 80 && code <= 82) return { en: 'Rain Showers', hi: 'बौछारें / बारिश', pa: 'ਮੀਂਹ ਦੇ ਛਿੱਟੇ' };
  if (code >= 95) return { en: 'Thunderstorm Risk', hi: 'आंधी और गरज-चमक', pa: 'ਗਰਜ-ਚਮਕ ਨਾਲ ਤੂਫ਼ਾਨ' };
  return { en: 'Variable Cloudiness', hi: 'बदलता मौसम', pa: 'ਬਦਲਦਾ ਮੌਸਮ' };
}

const weatherCache = new Map<string, { payload: DistrictWeatherPayload; cachedAtMs: number }>();
const CACHE_TTL_MS = 30 * 60 * 1000;
const STALE_AFTER_MS = 3 * 60 * 60 * 1000;

export async function fetchDistrictWeather(districtName: string): Promise<DistrictWeatherPayload> {
  const target =
    WEATHER_DISTRICTS.find((d) => d.key.toLowerCase() === districtName.trim().toLowerCase()) ||
    WEATHER_DISTRICTS[0]!;

  const cached = weatherCache.get(target.key);
  if (cached && Date.now() - cached.cachedAtMs < CACHE_TTL_MS) {
    return {
      ...cached.payload,
      stale: Date.now() - cached.cachedAtMs > STALE_AFTER_MS,
    };
  }

  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', String(target.latitude));
  url.searchParams.set('longitude', String(target.longitude));
  url.searchParams.set('current', 'temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m');
  url.searchParams.set('daily', 'temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code');
  url.searchParams.set('forecast_days', '3');
  url.searchParams.set('timezone', 'Asia/Kolkata');

  try {
    const resp = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json', 'User-Agent': 'MandiSaathi/1.2' },
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) {
      throw new Error(`Weather upstream HTTP ${resp.status}`);
    }
    const json = (await resp.json()) as {
      current?: {
        time?: string;
        temperature_2m?: number;
        relative_humidity_2m?: number;
        precipitation?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        time?: string[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_sum?: number[];
        weather_code?: number[];
      };
    };

    const current = json.current;
    const daily = json.daily;
    const weatherCode = typeof current?.weather_code === 'number' ? current.weather_code : null;
    const desc = describeWmoCode(weatherCode);

    const forecast = Array.isArray(daily?.time)
      ? daily.time.slice(0, 3).map((date, idx) => ({
          date,
          tempMinC: Number(daily.temperature_2m_min?.[idx] ?? 0),
          tempMaxC: Number(daily.temperature_2m_max?.[idx] ?? 0),
          rainfallMm: Number(daily.precipitation_sum?.[idx] ?? 0),
          weatherCode: Number(daily.weather_code?.[idx] ?? 0),
        }))
      : [];

    const payload: DistrictWeatherPayload = {
      district: target.key,
      state: target.state,
      latitude: target.latitude,
      longitude: target.longitude,
      available: typeof current?.temperature_2m === 'number',
      stale: false,
      source: 'Open-Meteo / ECMWF Model (Server-Verified)',
      sourceUrl: 'https://open-meteo.com/',
      observedAt: current?.time || null,
      fetchedAt: new Date().toISOString(),
      temperatureC: typeof current?.temperature_2m === 'number' ? Math.round(current.temperature_2m * 10) / 10 : null,
      tempMinC: forecast[0] ? Math.round(forecast[0].tempMinC * 10) / 10 : null,
      tempMaxC: forecast[0] ? Math.round(forecast[0].tempMaxC * 10) / 10 : null,
      relativeHumidity:
        typeof current?.relative_humidity_2m === 'number' ? Math.round(current.relative_humidity_2m) : null,
      rainfallMm: typeof current?.precipitation === 'number' ? Math.round(current.precipitation * 10) / 10 : null,
      windKmph: typeof current?.wind_speed_10m === 'number' ? Math.round(current.wind_speed_10m * 10) / 10 : null,
      weatherCode,
      conditionLabelEn: desc.en,
      conditionLabelHi: desc.hi,
      conditionLabelPa: desc.pa,
      forecast,
    };

    weatherCache.set(target.key, { payload, cachedAtMs: Date.now() });
    return payload;
  } catch (err) {
    if (cached) {
      return {
        ...cached.payload,
        stale: true,
        errorMessage: 'Showing cached weather observation; live weather sync temporarily unavailable.',
      };
    }
    return {
      district: target.key,
      state: target.state,
      latitude: target.latitude,
      longitude: target.longitude,
      available: false,
      stale: true,
      source: 'Open-Meteo / ECMWF',
      sourceUrl: 'https://open-meteo.com/',
      observedAt: null,
      fetchedAt: new Date().toISOString(),
      temperatureC: null,
      tempMinC: null,
      tempMaxC: null,
      relativeHumidity: null,
      rainfallMm: null,
      windKmph: null,
      weatherCode: null,
      conditionLabelEn: 'Live weather observation unavailable',
      conditionLabelHi: 'लाइव मौसम डेटा अभी उपलब्ध नहीं है',
      conditionLabelPa: 'ਲਾਈਵ ਮੌਸਮ ਡਾਟਾ ਉਪਲਬਧ ਨਹੀਂ ਹੈ',
      forecast: [],
      errorMessage: err instanceof Error ? err.message : 'Weather provider unreachable',
    };
  }
}
