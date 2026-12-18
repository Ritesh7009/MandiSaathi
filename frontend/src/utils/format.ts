import { Language } from '../types';

const IST_TIMEZONE = 'Asia/Kolkata';

const TODAY_WORD: Record<Language, string> = {
  en: 'Today',
  hi: 'आज',
  pa: 'ਅੱਜ',
  mr: 'आज',
  gu: 'આજે',
  bn: 'আজ',
  te: 'ఈరోజు',
  ta: 'இன்று',
  kn: 'ಇಂದು',
  ml: 'ഇന്ന്',
};

const YESTERDAY_WORD: Record<Language, string> = {
  en: 'Yesterday',
  hi: 'कल',
  pa: 'ਕੱਲ੍ਹ',
  mr: 'काल',
  gu: 'ગઈકાલે',
  bn: 'গতকাল',
  te: 'నిన్న',
  ta: 'நேற்று',
  kn: 'ನಿನ್ನೆ',
  ml: 'ഇന്നലെ',
};

const LIVE_TODAY_WORD: Record<Language, string> = {
  en: 'Live Today',
  hi: 'आज लाइव',
  pa: 'ਅੱਜ ਲਾਈਵ',
  mr: 'आज थेट',
  gu: 'આજે લાઇવ',
  bn: 'আজ লাইভ',
  te: 'ఈరోజు లైవ్',
  ta: 'இன்று நேரலை',
  kn: 'ಇಂದು ಲೈವ್',
  ml: 'ഇന്ന് ലൈവ്',
};

const LOCALE_MAP: Record<Language, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  pa: 'pa-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
  bn: 'bn-IN',
  te: 'te-IN',
  ta: 'ta-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
};

export function getIstDateIso(offsetDays = 0): string {
  const target = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: IST_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(target);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // fallback below
  }
  return target.toISOString().slice(0, 10);
}

export function getIstTodayIso(): string {
  return getIstDateIso(0);
}

export function getIstYesterdayIso(): string {
  return getIstDateIso(-1);
}

export function normalizeIsoDate(isoDate?: string | null): string {
  if (!isoDate) return '';
  const match = String(isoDate).trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match?.[1] || '';
}

export function isDateTodayIst(isoDate?: string | null): boolean {
  const norm = normalizeIsoDate(isoDate);
  return Boolean(norm && norm === getIstTodayIso());
}

export function isDateYesterdayIst(isoDate?: string | null): boolean {
  const norm = normalizeIsoDate(isoDate);
  return Boolean(norm && norm === getIstYesterdayIso());
}

export function formatIndianDateNumeric(isoOrTimestamp?: string | number | null): string {
  if (isoOrTimestamp === null || isoOrTimestamp === undefined || isoOrTimestamp === '') return '';
  const normIso = typeof isoOrTimestamp === 'string' ? normalizeIsoDate(isoOrTimestamp) : '';
  if (normIso && typeof isoOrTimestamp === 'string' && isoOrTimestamp.trim().length === 10) {
    const [y, m, d] = normIso.split('-');
    if (y && m && d) return `${d}/${m}/${y}`;
  }
  const dateObj = new Date(isoOrTimestamp);
  if (!Number.isFinite(dateObj.getTime())) {
    return typeof isoOrTimestamp === 'string' ? isoOrTimestamp : '';
  }
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: IST_TIMEZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(dateObj);
  } catch {
    return dateObj.toLocaleDateString('en-IN');
  }
}

export function formatDateTimeIst(isoOrTimestamp?: string | number | null, _language: Language = 'hi'): string {
  if (!isoOrTimestamp) return '';
  const dateObj = new Date(isoOrTimestamp);
  if (!Number.isFinite(dateObj.getTime())) return String(isoOrTimestamp);
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: IST_TIMEZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(dateObj);
  } catch {
    return formatIndianDateNumeric(isoOrTimestamp);
  }
}

function parseIstDateForDisplay(isoDate: string): Date | null {
  const norm = normalizeIsoDate(isoDate);
  if (!norm) return null;
  const parsed = new Date(`${norm}T12:00:00+05:30`);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

const PA_MONTH_NAMES = [
  'ਜਨਵਰੀ',
  'ਫ਼ਰਵਰੀ',
  'ਮਾਰਚ',
  'ਅਪ੍ਰੈਲ',
  'ਮਈ',
  'ਜੂਨ',
  'ਜੁਲਾਈ',
  'ਅਗਸਤ',
  'ਸਤੰਬਰ',
  'ਅਕਤੂਬਰ',
  'ਨਵੰਬਰ',
  'ਦਸੰਬਰ',
];

const HI_MONTH_NAMES = [
  'जनवरी',
  'फ़रवरी',
  'मार्च',
  'अप्रैल',
  'मई',
  'जून',
  'जुलाई',
  'अगस्त',
  'सितंबर',
  'अक्टूबर',
  'नवंबर',
  'दिसंबर',
];

const EN_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatDayMonth(isoDate: string | undefined | null, language: Language): string {
  if (!isoDate) return '';
  const norm = normalizeIsoDate(isoDate);
  const parsed = parseIstDateForDisplay(isoDate);
  if (!parsed) return formatIndianDateNumeric(isoDate);

  const monthIdx = norm ? Number(norm.slice(5, 7)) - 1 : parsed.getUTCMonth();
  const dayNum = norm ? Number(norm.slice(8, 10)) : parsed.getUTCDate();

  if (language === 'pa' && monthIdx >= 0 && monthIdx < 12) {
    return `${dayNum} ${PA_MONTH_NAMES[monthIdx]}`;
  }
  if (language === 'hi' && monthIdx >= 0 && monthIdx < 12) {
    return `${dayNum} ${HI_MONTH_NAMES[monthIdx]}`;
  }

  const locale = LOCALE_MAP[language] || 'hi-IN';
  try {
    const formatted = new Intl.DateTimeFormat(locale, {
      timeZone: IST_TIMEZONE,
      day: 'numeric',
      month: 'long',
    }).format(parsed);
    if (/^M\d{1,2}\b|\bM\d{1,2}\b/.test(formatted) && monthIdx >= 0 && monthIdx < 12) {
      return `${dayNum} ${EN_MONTH_NAMES[monthIdx]}`;
    }
    return formatted;
  } catch {
    return formatIndianDateNumeric(isoDate);
  }
}

export function formatFarmerRelativeDate(
  isoDate: string | undefined | null,
  language: Language,
  options?: { withRatesSuffix?: boolean },
): string {
  if (!isoDate) return '';
  const norm = normalizeIsoDate(isoDate);
  if (!norm) return formatIndianDateNumeric(isoDate);

  const dayMonth = formatDayMonth(norm, language);
  const withSuffix = Boolean(options?.withRatesSuffix);

  if (isDateTodayIst(norm)) {
    if (!withSuffix) return `${TODAY_WORD[language]}, ${dayMonth}`;
    if (language === 'hi') return `आज, ${dayMonth} के भाव`;
    if (language === 'pa') return `ਅੱਜ, ${dayMonth} ਦੇ ਭਾਅ`;
    if (language === 'en') return `Today, ${dayMonth}`;
    return `${TODAY_WORD[language]}, ${dayMonth}`;
  }

  if (isDateYesterdayIst(norm)) {
    if (!withSuffix) return `${YESTERDAY_WORD[language]}, ${dayMonth}`;
    if (language === 'hi') return `कल, ${dayMonth} के भाव`;
    if (language === 'pa') return `ਕੱਲ੍ਹ, ${dayMonth} ਦੇ ਭਾਅ`;
    if (language === 'en') return `Yesterday, ${dayMonth}`;
    return `${YESTERDAY_WORD[language]}, ${dayMonth}`;
  }

  if (!withSuffix) return dayMonth;
  if (language === 'hi') return `${dayMonth} के भाव`;
  if (language === 'pa') return `${dayMonth} ਦੇ ਭਾਅ`;
  return dayMonth;
}

export function getLiveTodayLabel(language: Language): string {
  return LIVE_TODAY_WORD[language] || LIVE_TODAY_WORD.en;
}

export function formatPriceUnit(unit: string | undefined | null, language: Language, withSlash = true): string {
  const raw = (unit || 'QUINTAL').toUpperCase();
  let labelEn = 'Quintal';
  let labelHi = 'क्विंटल';
  let labelPa = 'ਕੁਇੰਟਲ';
  let labelMr = 'क्विंटल';
  let labelGu = 'ક્વિન્ટલ';
  let labelBn = 'কুইন্টাল';
  let labelTe = 'క్వింటాల్';
  let labelTa = 'குவிண்டால்';
  let labelKn = 'ಕ್ವಿಂಟಾಲ್';
  let labelMl = 'ക്വിന്റൽ';

  if (raw.includes('KG') || raw.includes('KILO')) {
    labelEn = 'Kg';
    labelHi = 'किग्रा';
    labelPa = 'ਕਿਲੋ';
    labelMr = 'किलो';
    labelGu = 'કિલો';
    labelBn = 'কেজি';
    labelTe = 'కిలో';
    labelTa = 'கிலோ';
    labelKn = 'ಕೆಜಿ';
    labelMl = 'കിലോ';
  } else if (raw.includes('TON') || raw.includes('MT')) {
    labelEn = 'Ton';
    labelHi = 'टन';
    labelPa = 'ਟਨ';
    labelMr = 'टन';
    labelGu = 'ટન';
    labelBn = 'টন';
    labelTe = 'టన్ను';
    labelTa = 'டன்';
    labelKn = 'ಟನ್';
    labelMl = 'ടൺ';
  } else if (raw.includes('DOZEN') || raw.includes('DZ')) {
    labelEn = 'Dozen';
    labelHi = 'दर्जन';
    labelPa = 'ਦਰਜਨ';
    labelMr = 'डझन';
    labelGu = 'ડઝન';
    labelBn = 'ডজন';
    labelTe = 'డజను';
    labelTa = 'டஜன்';
    labelKn = 'ಡಜನ್';
    labelMl = 'ഡസൻ';
  } else if (raw.includes('NO') || raw.includes('PIECE') || raw.includes('UNIT')) {
    labelEn = 'Piece';
    labelHi = 'नग';
    labelPa = 'ਨਗ';
    labelMr = 'नग';
    labelGu = 'નંગ';
    labelBn = 'টি';
    labelTe = 'నగ';
    labelTa = 'எண்ணம்';
    labelKn = 'ನಗ';
    labelMl = 'എണ്ണം';
  }

  const map: Record<Language, string> = {
    en: labelEn,
    hi: labelHi,
    pa: labelPa,
    mr: labelMr,
    gu: labelGu,
    bn: labelBn,
    te: labelTe,
    ta: labelTa,
    kn: labelKn,
    ml: labelMl,
  };
  const chosen = map[language] || labelEn;
  return withSlash ? `₹/${chosen}` : chosen;
}

export function formatArrivalQuantity(qty: number | null | undefined, language: Language): string {
  if (qty === null || qty === undefined || !Number.isFinite(qty)) return '—';
  const unitWord = formatPriceUnit('QUINTAL', language, false);
  return `${qty.toLocaleString('en-IN')} ${unitWord}`;
}

export function sanitizeCommoditySpelling(rawName?: string | null): string {
  if (!rawName) return '';
  return rawName
    .replace(/cucumbar\s*\(/gi, 'Cucumber (')
    .replace(/\bcucumbar\b/gi, 'Cucumber')
    .replace(/\braddish\b/gi, 'Radish')
    .replace(/\bsnakeguard\b/gi, 'Snake Gourd')
    .replace(/\bashgourd\b/gi, 'Ash Gourd')
    .replace(/\bfrench beans\(frasbean\)/gi, 'French Beans (Frasbean)')
    .replace(/\bcowpea\(veg\)/gi, 'Cowpea (Veg)')
    .replace(/\blittle gourd\(kundru\)/gi, 'Little Gourd (Kundru)')
    .replace(/\belegant\b/gi, 'Elegant')
    .replace(/\bmoath dal\b/gi, 'Moth Dal')
    .replace(/\s+/g, ' ')
    .trim();
}

const INDIAN_STATE_LOCALIZATIONS: Record<string, Partial<Record<Language, string>>> = {
  'andhra pradesh': { en: 'Andhra Pradesh', hi: 'आंध्र प्रदेश', pa: 'ਆਂਧਰਾ ਪ੍ਰਦੇਸ਼', mr: 'आंध्र प्रदेश', gu: 'આંધ્ર પ્રદેશ', bn: 'অন্ধ্র প্রদেশ', te: 'ఆంధ్రప్రదేశ్', ta: 'ஆந்திரப் பிரதேசம்', kn: 'ಆಂಧ್ರ ಪ್ರದೇಶ', ml: 'ആന്ധ്ര പ്രദേശ്' },
  'arunachal pradesh': { en: 'Arunachal Pradesh', hi: 'अरुणाचल प्रदेश', pa: 'ਅਰੁਣਾਚਲ ਪ੍ਰਦੇਸ਼' },
  'assam': { en: 'Assam', hi: 'असम', pa: 'ਅਸਾਮ', bn: 'আসাম' },
  'bihar': { en: 'Bihar', hi: 'बिहार', pa: 'ਬਿਹਾਰ', bn: 'বিহার' },
  'chandigarh': { en: 'Chandigarh', hi: 'चंडीगढ़', pa: 'ਚੰਡੀਗੜ੍ਹ' },
  'chhattisgarh': { en: 'Chhattisgarh', hi: 'छत्तीसगढ़', pa: 'ਛੱਤੀਸਗੜ੍ਹ' },
  'delhi': { en: 'Delhi', hi: 'दिल्ली', pa: 'ਦਿੱਲੀ', mr: 'दिल्ली', gu: 'દિલ્હી', bn: 'দিল্লি' },
  'nct of delhi': { en: 'Delhi', hi: 'दिल्ली', pa: 'ਦਿੱਲੀ' },
  'goa': { en: 'Goa', hi: 'गोवा', pa: 'ਗੋਆ', mr: 'गोवा' },
  'gujarat': { en: 'Gujarat', hi: 'गुजरात', pa: 'ਗੁਜਰਾਤ', mr: 'गुजरात', gu: 'ગુજરાત', bn: 'গুজরাট' },
  'haryana': { en: 'Haryana', hi: 'हरियाणा', pa: 'ਹਰਿਆਣਾ', mr: 'हरियाणा', gu: 'હરિયાણા' },
  'himachal pradesh': { en: 'Himachal Pradesh', hi: 'हिमाचल प्रदेश', pa: 'ਹਿਮਾਚਲ ਪ੍ਰਦੇਸ਼' },
  'jammu and kashmir': { en: 'Jammu & Kashmir', hi: 'जम्मू-कश्मीर', pa: 'ਜੰਮੂ-ਕਸ਼ਮੀਰ' },
  'jharkhand': { en: 'Jharkhand', hi: 'झारखंड', pa: 'ਝਾਰਖੰਡ', bn: 'ঝাড়খণ্ড' },
  'karnataka': { en: 'Karnataka', hi: 'कर्नाटक', pa: 'ਕਰਨਾਟਕ', kn: 'ಕರ್ನಾಟಕ', ta: 'கர்நாடகா', te: 'కర్ణాటక', ml: 'കർണാടക' },
  'kerala': { en: 'Kerala', hi: 'केरल', pa: 'ਕੇਰਲ', ml: 'കേരളം', ta: 'கேரளா' },
  'keralam': { en: 'Kerala', hi: 'केरल', pa: 'ਕੇਰਲ', ml: 'കേരളം', ta: 'கேரளா' },
  'madhya pradesh': { en: 'Madhya Pradesh', hi: 'मध्य प्रदेश', pa: 'ਮੱਧ ਪ੍ਰਦੇਸ਼', mr: 'मध्य प्रदेश', gu: 'મધ્ય પ્રદેશ' },
  'maharashtra': { en: 'Maharashtra', hi: 'महाराष्ट्र', pa: 'ਮਹਾਰਾਸ਼ਟਰ', mr: 'महाराष्ट्र', gu: 'મહારાષ્ટ્ર' },
  'manipur': { en: 'Manipur', hi: 'मणिपुर', pa: 'ਮਣੀਪੁਰ' },
  'meghalaya': { en: 'Meghalaya', hi: 'मेघालय', pa: 'ਮੇਘਾਲਿਆ' },
  'mizoram': { en: 'Mizoram', hi: 'मिजोरम', pa: 'ਮਿਜ਼ੋਰਮ' },
  'nagaland': { en: 'Nagaland', hi: 'नागालैंड', pa: 'ਨਾਗਾਲੈਂਡ' },
  'odisha': { en: 'Odisha', hi: 'ओडिशा', pa: 'ਓਡੀਸ਼ਾ', bn: 'ওড়িশা' },
  'puducherry': { en: 'Puducherry', hi: 'पुदुच्चेरी', pa: 'ਪੁਡੂਚੇਰੀ', ta: 'புதுச்சேரி' },
  'pondicherry': { en: 'Puducherry', hi: 'पुदुच्चेरी', pa: 'ਪੁਡੂਚੇਰੀ', ta: 'புதுச்சேரி' },
  'punjab': { en: 'Punjab', hi: 'पंजाब', pa: 'ਪੰਜਾਬ', mr: 'पंजाब', gu: 'પંજાબ', bn: 'পাঞ্জাব' },
  'rajasthan': { en: 'Rajasthan', hi: 'राजस्थान', pa: 'ਰਾਜਸਥਾਨ', mr: 'राजस्थान', gu: 'રાજસ્થાન' },
  'sikkim': { en: 'Sikkim', hi: 'सिक्किम', pa: 'ਸਿੱਕਮ' },
  'tamil nadu': { en: 'Tamil Nadu', hi: 'तमिलनाडु', pa: 'ਤਾਮਿਲਨਾਡੂ', ta: 'தமிழ்நாடு', te: 'తమిళనాడు', kn: 'ತಮಿಳುನಾಡು', ml: 'തമിഴ്നാട്' },
  'telangana': { en: 'Telangana', hi: 'तेलंगाना', pa: 'ਤੇਲੰਗਾਨਾ', te: 'తెలంగాణ', kn: 'ತೆಲಂಗಾಣ' },
  'tripura': { en: 'Tripura', hi: 'त्रिपुरा', pa: 'ਤ੍ਰਿਪੁਰਾ', bn: 'ত্রিপুরা' },
  'uttar pradesh': { en: 'Uttar Pradesh', hi: 'उत्तर प्रदेश', pa: 'ਉੱਤਰ ਪ੍ਰਦੇਸ਼', mr: 'उत्तर प्रदेश' },
  'uttarakhand': { en: 'Uttarakhand', hi: 'उत्तराखंड', pa: 'ਉੱਤਰਾਖੰਡ' },
  'west bengal': { en: 'West Bengal', hi: 'पश्चिम बंगाल', pa: 'ਪੱਛਮੀ ਬੰਗਾਲ', bn: 'পশ্চিমবঙ্গ' },
};

export function localizeStateName(stateName: string | undefined | null, language: Language): string {
  if (!stateName) return '';
  const key = stateName.trim().toLowerCase();
  const entry = INDIAN_STATE_LOCALIZATIONS[key];
  if (entry?.[language]) return entry[language]!;
  return stateName;
}
