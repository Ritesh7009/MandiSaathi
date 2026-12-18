import { LANGUAGE_SUPPORT_MATRIX, isGnaniConfigured } from '../integrations/gnaniClient.ts';
import { marketRepository } from '../repositories/marketRepository.ts';
import { compareMarkets } from './comparisonService.ts';
import type { PriceRecordDto } from '../types.ts';

export interface VoiceQueryResponseDto {
  transcript: string;
  detectedLanguage: string;
  languageSupportTier: 'COMPLETE' | 'CORE_LOCALIZED';
  intent: string;
  extractedEntities: Record<string, string>;
  priceRecords: PriceRecordDto[];
  responseText: string;
  responseTextHi: string;
  responseTextPa: string;
  audioBase64: string | null;
  source: string;
  reportingDate: string | null;
  aiServiceStatus: string;
  isLiveGnaniConnected: boolean;
  engineNotice: string;
  relatedQueries: string[];
  clarificationNeeded?: boolean;
  requestedLocationUnavailable?: boolean;
  backendLatencyMs: number;
  sttLatencyMs?: number;
  statusCode?: number;
  errorCode?: string;
}

const CROP_SYNONYMS: Array<{ code: string; terms: string[] }> = [
  {
    code: 'WHEAT',
    terms: [
      'wheat',
      'wheats',
      'gehu',
      'gehun',
      'kanak',
      'गेहूं',
      'गेहूँ',
      'गेहुं',
      'गेंहू',
      'कनक',
      'ਕਣਕ',
      'गहू',
      'ઘઉં',
      'গম',
      'గోధుమ',
      'கோதுமை',
      'ಗೋಧಿ',
      'ഗോതമ്പ്',
    ],
  },
  {
    code: 'PADDY',
    terms: [
      'paddy',
      'dhan',
      'rice',
      'basmati',
      'धान',
      'चावल',
      'ਝੋਨਾ',
      'भात',
      'ડાંગર',
      'ধান',
      'వరి',
      'நெல்',
      'ಭತ್ತ',
      'നെല്ല്',
    ],
  },
  {
    code: 'ONION',
    terms: [
      'onion',
      'onions',
      'pyaz',
      'pyaj',
      'kanda',
      'प्याज',
      'प्याज़',
      'प्याजों',
      'प्याज़ों',
      'कांदा',
      'ਪਿਆਜ਼',
      'ડુંગળી',
      'পেঁয়াজ',
      'ఉల్లిపాయ',
      'வெங்காயம்',
      'ಈರುಳ್ಳಿ',
      'ഉള്ളി',
    ],
  },
  {
    code: 'POTATO',
    terms: [
      'potato',
      'potatoes',
      'aloo',
      'alu',
      'आलू',
      'आलुओं',
      'ਆਲੂ',
      'बटाटा',
      'બટાકા',
      'আলু',
      'బంగాళాదుంప',
      'உருளைக்கிழங்கு',
      'ಆಲೂಗಡ್ಡೆ',
      'ഉരുളക്കിഴങ്ങ്',
    ],
  },
  {
    code: 'TOMATO',
    terms: [
      'tomato',
      'tomatoes',
      'tamatar',
      'टमाटर',
      'टमाटरों',
      'ਟਮਾਟਰ',
      'टोमॅटो',
      'ટામેટા',
      'টমেটো',
      'టమాటా',
      'தக்காளி',
      'ಟೊಮೆಟೊ',
      'തക്കാളി',
    ],
  },
  {
    code: 'MUSTARD',
    terms: [
      'mustard',
      'sarson',
      'sarso',
      'सरसों',
      'ਸਰ੍ਹੋਂ',
      'मोहरी',
      'સરસવ',
      'সরিষা',
      'ఆవాలు',
      'கடுகு',
      'ಸಾಸಿವೆ',
      'കടുക്',
    ],
  },
  {
    code: 'CUMIN',
    terms: [
      'cumin',
      'cumins',
      'jeera',
      'jeere',
      'zeera',
      'jira',
      'जीरा',
      'जीरे',
      'ज़ीरा',
      'ज़िरे',
      'जिरे',
      'ਜ਼ੀਰਾ',
      'ਜ਼ੀਰੇ',
      'જીરું',
      'জিরা',
      'జీలకర్ర',
      'சீரகம்',
      'ಜೀರಿಗೆ',
      'ജീരകം',
    ],
  },
  {
    code: 'COTTON',
    terms: [
      'cotton',
      'kapas',
      'narma',
      'कपास',
      'नरमा',
      'ਕਪਾਹ',
      'कापूस',
      'કપાસ',
      'তুলা',
      'పత్తి',
      'பருத்தி',
      'ಹತ್ತಿ',
      'പരുത്തി',
    ],
  },
  {
    code: 'SOYBEAN',
    terms: [
      'soybean',
      'soybeans',
      'soyabean',
      'soyabeans',
      'soya',
      'सोयाबीन',
      'ਸੋਇਆਬੀਨ',
      'સોયાબીન',
      'সয়াবিন',
      'సోయాబీన్',
      'சோயாபீன்',
      'ಸೋಯಾಬೀನ್',
      'സോയാബീൻ',
    ],
  },
  {
    code: 'CHANA',
    terms: [
      'chana',
      'chane',
      'gram',
      'chickpea',
      'chickpeas',
      'चना',
      'चने',
      'ਛੋਲੇ',
      'हरभरा',
      'ચણા',
      'ছোলা',
      'శనగలు',
      'கொண்டைக்கடலை',
      'ಕಡಲೆ',
      'കടല',
    ],
  },
  {
    code: 'CHILLI',
    terms: [
      'chilli',
      'chillies',
      'chili',
      'mirch',
      'mirchi',
      'मिर्च',
      'मिर्ची',
      'ਮਿਰਚ',
      'मिरची',
      'મરચા',
      'মরিচ',
      'మిర్చి',
      'மிளகாய்',
      'ಮೆಣಸಿನಕಾಯಿ',
      'മുളക്',
    ],
  },
  {
    code: 'TURMERIC',
    terms: [
      'turmeric',
      'haldi',
      'हल्दी',
      'ਹਲਦੀ',
      'हळद',
      'હળદર',
      'হলুদ',
      'పసుపు',
      'மஞ்சள்',
      'ಅರಿಶಿನ',
      'മഞ്ഞൾ',
    ],
  },
  {
    code: 'GROUNDNUT',
    terms: [
      'groundnut',
      'groundnuts',
      'peanut',
      'peanuts',
      'mungfali',
      'मूंगफली',
      'ਮੂੰਗਫਲੀ',
      'शेंगदाणा',
      'મગફળી',
      'চিনাবাদাম',
      'వేరుశెనగ',
      'நிலக்கடலை',
      'ಕಡಲೆಕಾಯಿ',
      'നിലക്കടല',
    ],
  },
  {
    code: 'MAIZE',
    terms: [
      'maize',
      'corn',
      'makka',
      'makki',
      'मक्का',
      'ਮੱਕੀ',
      'मका',
      'મકાઈ',
      'ভুট্টা',
      'మొక్కజొన్న',
      'மக்காச்சோளம்',
      'ಮೆಕ್ಕೆಜೋಳ',
      'ചോളം',
    ],
  },
  {
    code: 'GARLIC',
    terms: [
      'garlic',
      'lahsun',
      'लहसुन',
      'ਲਸਣ',
      'लसूण',
      'લસણ',
      'রসুন',
      'వెల్లుల్లి',
      'பூண்டு',
      'ಬೆಳ್ಳುಳ್ಳಿ',
      'വെളുത്തുള്ളി',
    ],
  },
  {
    code: 'TUR',
    terms: [
      'tur',
      'toor',
      'arhar',
      'अरहर',
      'तूर',
      'ਅਰਹਰ',
      'તુવેર',
      'অড়হর',
      'కందులు',
      'துவரை',
      'ತೊಗರಿ',
      'തുവര',
    ],
  },
];

const MANDI_SYNONYMS: Array<{ code: string; name: string; terms: string[] }> = [
  { code: 'KHANNA_PB', name: 'Khanna', terms: ['khanna', 'खन्ना', 'ਖੰਨਾ'] },
  { code: 'KARNAL_HR', name: 'Karnal', terms: ['karnal', 'करनाल', 'ਕਰਨਾਲ'] },
  { code: 'AMRITSAR_PB', name: 'Amritsar', terms: ['amritsar', 'अमृतसर', 'ਅੰਮ੍ਰਿਤਸਰ'] },
  { code: 'SIRSA_HR', name: 'Sirsa', terms: ['sirsa', 'सिरसा', 'ਸਿਰਸਾ'] },
  { code: 'UNJHA_GJ', name: 'Unjha', terms: ['unjha', 'ऊंझा', 'ઊંઝા'] },
  { code: 'LASALGAON_MH', name: 'Lasalgaon', terms: ['lasalgaon', 'लासलगांव', 'लासलगाव', 'nashik', 'नाशिक'] },
  { code: 'INDORE_MP', name: 'Indore', terms: ['indore', 'इंदौर'] },
  { code: 'AZADPUR_DL', name: 'Azadpur', terms: ['azadpur', 'आजादपुर', 'delhi', 'दिल्ली'] },
  {
    code: 'JODHPUR_GRAIN_RJ',
    name: 'Jodhpur',
    terms: ['jodhpur', 'जोधपुर', 'jeera mandi', 'जीरा मंडी'],
  },
  { code: 'GUNTUR_AP', name: 'Guntur', terms: ['guntur', 'गुंटूर', 'గుంటూరు'] },
  { code: 'KOLAR_KA', name: 'Kolar', terms: ['kolar', 'कोलार', 'ಕೋಲಾರ'] },
  { code: 'ERODE_TN', name: 'Erode', terms: ['erode', 'इरोड', 'ஈரோடு'] },
  { code: 'BURDWAN_WB', name: 'Burdwan', terms: ['burdwan', 'bardhaman', 'बर्धमान', 'বর্ধমান'] },
  { code: 'KOCHI_KL', name: 'Kochi', terms: ['kochi', 'कोच्चि', 'കൊച്ചി'] },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isAsciiTerm(term: string): boolean {
  return /^[a-z0-9\s-]+$/i.test(term);
}

/**
 * Boundary-safe multilingual term matching so substrings inside unrelated words
 * (e.g., "price" containing "rice", "return" containing "tur", "kilogram" containing "gram")
 * NEVER trigger false commodity or mandi matches.
 */
export function matchesSynonymTerm(queryText: string, term: string): boolean {
  const escaped = escapeRegex(term.trim());
  if (!escaped) return false;

  if (isAsciiTerm(term)) {
    const regex = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
    return regex.test(queryText);
  }

  const regex = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu');
  return regex.test(queryText);
}

function stripMandiDisambiguationPhrases(queryText: string): string {
  // Remove composite mandi names containing a crop keyword (e.g., "Jeera Mandi Jodhpur")
  // so asking for "Wheat price in Jeera Mandi Jodhpur" does not erroneously match CUMIN.
  return queryText
    .replace(/(?<![a-z0-9])jeera\s+mandi(?![a-z0-9])/gi, ' ')
    .replace(/जीरा\s+मंडी/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const LOCALIZED_STRINGS: Record<
  string,
  {
    clarify: string;
    noOfficialData: (crop: string, location?: string) => string;
    priceReport: (crop: string, mandi: string, modal: number, min: number, max: number, unit: string, date: string, source: string) => string;
    schemeInfo: (names: string) => string;
    grievanceHelp: string;
  }
> = {
  en: {
    clarify:
      'Please specify a crop name (for example Wheat, Onion, Mustard, Cumin/Jeera, or Paddy) and optionally your mandi or district so I can check verified auction prices.',
    noOfficialData: (crop, loc) =>
      loc
        ? `No official price filing is currently ingested for ${crop} at ${loc}. Use "Refresh Rates" to sync live Agmarknet filings without substituting another mandi.`
        : `No official price filing is currently ingested for ${crop}. Use "Refresh Rates" to sync live Agmarknet data from data.gov.in.`,
    priceReport: (crop, mandi, modal, min, max, unit, date, source) =>
      `${crop} at ${mandi} (${date}): Modal price ₹${modal}/${unit} (Range ₹${min}–₹${max}/${unit}). Source: ${source}.`,
    schemeInfo: (names) =>
      `Active farmer schemes in directory: ${names}. Open the Government Schemes page to check eligibility and official portal links.`,
    grievanceHelp:
      'You can record mandi weighment, fee, or payment issues in the Complaints section. Note: MandiSaathi records are internal personal ledgers and are not sent automatically to government portals.',
  },
  hi: {
    clarify:
      'कृपया फसल का नाम (जैसे गेहूं, प्याज, सरसों, जीरा या धान) और अपनी मंडी या जिला बताएं ताकि सत्यापित भाव जांचे जा सकें।',
    noOfficialData: (crop, loc) =>
      loc
        ? `${loc} मंडी में ${crop} के लिए अभी कोई आधिकारिक भाव दर्ज नहीं मिला। कृपया लाइव एगमार्कनेट डेटा सिंक करें—किसी अन्य मंडी का भाव गलत तरीके से नहीं दिखाया गया है।`
        : `${crop} के लिए अभी कोई आधिकारिक भाव उपलब्ध नहीं है। लाइव सरकारी डेटा लाने के लिए "भाव रीफ्रेश करें" दबाएं।`,
    priceReport: (crop, mandi, modal, min, max, unit, date, source) =>
      `${mandi} में ${crop} (${date}): मॉडल भाव ₹${modal}/${unit} (न्यूनतम ₹${min} – अधिकतम ₹${max})। स्रोत: ${source}।`,
    schemeInfo: (names) =>
      `प्रमुख किसान कल्याण योजनाएं: ${names}। पात्रता व आधिकारिक पोर्टल लिंक के लिए सरकारी योजनाएं पृष्ठ देखें।`,
    grievanceHelp:
      'आप तौल, कटौती या भुगतान संबंधी समस्याएं शिकायत अनुभाग में दर्ज कर सकते हैं। सूचना: यह मंडी साथी का आंतरिक रिकॉर्ड है, सरकारी पोर्टल नहीं।',
  },
  pa: {
    clarify:
      'ਕਿਰਪਾ ਕਰਕੇ ਫ਼ਸਲ ਦਾ ਨਾਮ (ਜਿਵੇਂ ਕਣਕ, ਪਿਆਜ਼, ਸਰ੍ਹੋਂ, ਜ਼ੀਰਾ ਜਾਂ ਝੋਨਾ) ਅਤੇ ਮੰਡੀ/ਜ਼ਿਲ੍ਹਾ ਦੱਸੋ ਤਾਂ ਜੋ ਪ੍ਰਮਾਣਿਤ ਭਾਅ ਦੱਸੇ ਜਾ ਸਕਣ।',
    noOfficialData: (crop, loc) =>
      loc
        ? `${loc} ਮੰਡੀ ਵਿੱਚ ${crop} ਦਾ ਕੋਈ ਅਧਿਕਾਰਤ ਭਾਅ ਫਿਲਹਾਲ ਦਰਜ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਲਾਈਵ ਐਗਮਾਰਕਨੈੱਟ ਡਾਟਾ ਸਿੰਕ ਕਰੋ।`
        : `${crop} ਦਾ ਕੋਈ ਅਧਿਕਾਰਤ ਭਾਅ ਫਿਲਹਾਲ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।`,
    priceReport: (crop, mandi, modal, min, max, unit, date, source) =>
      `${mandi} ਵਿੱਚ ${crop} (${date}): ਮਾਡਲ ਭਾਅ ₹${modal}/${unit} (ਘੱਟੋ-ਘੱਟ ₹${min} – ਵੱਧ ₹${max})। ਸਰੋਤ: ${source}।`,
    schemeInfo: (names) => `ਮੁੱਖ ਕਿਸਾਨ ਭਲਾਈ ਸਕੀਮਾਂ: ${names}।`,
    grievanceHelp:
      'ਤੁਸੀਂ ਮੰਡੀ ਸਮੱਸਿਆਵਾਂ ਸ਼ਿਕਾਇਤ ਪੰਨੇ ਤੇ ਦਰਜ ਕਰ ਸਕਦੇ ਹੋ। ਇਹ ਮੰਡੀ ਸਾਥੀ ਦਾ ਨਿੱਜੀ ਅੰਦਰੂਨੀ ਰਿਕਾਰਡ ਹੈ।',
  },
  mr: {
    clarify: 'कृपया पिकाचे नाव (उदा. गहू, कांदा, सोयाबीन, हरभरा) आणि बाजार समितीचे नाव सांगा.',
    noOfficialData: (crop, loc) =>
      loc
        ? `${loc} बाजार समितीत ${crop} साठी सध्या अधिकृत दर उपलब्ध नाहीत.`
        : `${crop} साठी सध्या अधिकृत दर उपलब्ध नाहीत. कृपया लाइव्ह डेटा सिंक करा.`,
    priceReport: (crop, mandi, modal, min, max, unit, date, source) =>
      `${mandi} येथे ${crop} (${date}): सरासरी दर ₹${modal}/${unit} (किमान ₹${min} – कमाल ₹${max}). स्रोत: ${source}.`,
    schemeInfo: (names) => `प्रमुख शेतकरी योजना: ${names}.`,
    grievanceHelp: 'तुम्ही तक्रार विभागात मंडी समस्या नोंदवू शकता (हे अंतर्गत नोंदणी आहे, सरकारी पोर्टल नाही).',
  },
  gu: {
    clarify: 'કૃપા કરીને પાકનું નામ (જેમ કે ઘઉં, જીરું, ડુંગળી, કપાસ) અને માર્કેટ યાર્ડનું નામ જણાવો.',
    noOfficialData: (crop, loc) =>
      loc
        ? `${loc} યાર્ડમાં ${crop} માટે હાલમાં કોઈ સત્તાવાર ભાવ ઉપલબ્ધ નથી.`
        : `${crop} માટે હાલમાં કોઈ સત્તાવાર ભાવ ઉપલબ્ધ નથી.`,
    priceReport: (crop, mandi, modal, min, max, unit, date, source) =>
      `${mandi} ખાતે ${crop} (${date}): સરેરાશ ભાવ ₹${modal}/${unit} (ઓછામાં ઓછો ₹${min} – વધુમાં વધુ ₹${max}). સ્ત્રોત: ${source}.`,
    schemeInfo: (names) => `મુખ્ય ખેડૂત યોજનાઓ: ${names}.`,
    grievanceHelp: 'તમે ફરિયાદ વિભાગમાં સમસ્યા નોંધાવી શકો છો (આ પ્લેટફોર્મનો આંતરિક રેકોર્ડ છે).',
  },
  bn: {
    clarify: 'দয়া করে ফসলের নাম (যেমন ধান, গম, আলু, পেঁয়াজ) এবং মান্ডি বা জেলার নাম লিখুন।',
    noOfficialData: (crop, loc) =>
      loc
        ? `${loc} বাজারে ${crop}-এর জন্য বর্তমানে কোনো সরকারি মূল্য নথিভুক্ত নেই।`
        : `${crop}-এর জন্য বর্তমানে কোনো সরকারি মূল্য পাওয়া যায়নি।`,
    priceReport: (crop, mandi, modal, min, max, unit, date, source) =>
      `${mandi}-তে ${crop} (${date}): গড় দাম ₹${modal}/${unit} (সর্বনিম্ন ₹${min} – সর্বোচ্চ ₹${max})। উৎস: ${source}।`,
    schemeInfo: (names) => `কৃষক কল্যাণ প্রকল্পসমূহ: ${names}।`,
    grievanceHelp: 'আপনি অভিযোগ বিভাগে সমস্যা নথিভুক্ত করতে পারেন (এটি প্ল্যাটফর্মের অভ্যন্তরীণ রেকর্ড)।',
  },
  te: {
    clarify: 'దయచేసి పంట పేరు (ఉదా. మిర్చి, పసుపు, వరి, ఉల్లిపాయ) మరియు మార్కెట్ యార్డు పేరు తెలియజేయండి.',
    noOfficialData: (crop, loc) =>
      loc
        ? `${loc} మార్కెట్‌లో ${crop} కోసం ప్రస్తుతం అధికారిక ధర అందుబాటులో లేదు.`
        : `${crop} కోసం ప్రస్తుతం అధికారిక ధర అందుబాటులో లేదు.`,
    priceReport: (crop, mandi, modal, min, max, unit, date, source) =>
      `${mandi} లో ${crop} (${date}): మోడల్ ధర ₹${modal}/${unit} (కనిష్టం ₹${min} – గరిష్టం ₹${max}). మూలం: ${source}.`,
    schemeInfo: (names) => `రైతు సంక్షేమ పథకాలు: ${names}.`,
    grievanceHelp: 'మీరు ఫిర్యాదు విభాగంలో సమస్యను నమోదు చేయవచ్చు (ఇది అంతర్గత రికార్డు మాత్రమే).',
  },
  ta: {
    clarify: 'தயவுசெய்து பயிர் பெயர் (எ.கா. மஞ்சள், நெல், வெங்காயம், மிளகாய்) மற்றும் சந்தை பெயரைக் குறிப்பிடவும்.',
    noOfficialData: (crop, loc) =>
      loc
        ? `${loc} சந்தையில் ${crop} க்கான அதிகாரப்பூர்வ விலை தற்போது இல்லை.`
        : `${crop} க்கான அதிகாரப்பூர்வ விலை தற்போது இல்லை.`,
    priceReport: (crop, mandi, modal, min, max, unit, date, source) =>
      `${mandi} இல் ${crop} (${date}): மாதிரி விலை ₹${modal}/${unit} (குறைந்தபட்சம் ₹${min} – அதிகபட்சம் ₹${max}). ஆதாரம்: ${source}.`,
    schemeInfo: (names) => `விவசாய நலத்திட்டங்கள்: ${names}.`,
    grievanceHelp: 'நீங்கள் புகார் பிரிவில் உங்கள் பிரச்சனையைப் பதிவு செய்யலாம் (இது உள் பதிவு மட்டுமே).',
  },
  kn: {
    clarify: 'ದಯವಿಟ್ಟು ಬೆಳೆಯ ಹೆಸರು (ಉದಾ. ಮೆಣಸಿನಕಾಯಿ, ಟೊಮೆಟೊ, ರಾಗಿ, ಗೋಧಿ) ಮತ್ತು ಮಾರುಕಟ್ಟೆಯ ಹೆಸರನ್ನು ತಿಳಿಸಿ.',
    noOfficialData: (crop, loc) =>
      loc
        ? `${loc} ಮಾರುಕಟ್ಟೆಯಲ್ಲಿ ${crop} ಗೆ ಪ್ರಸ್ತುತ ಅಧಿಕೃತ ದರ ಲಭ್ಯವಿಲ್ಲ.`
        : `${crop} ಗೆ ಪ್ರಸ್ತುತ ಅಧಿಕೃತ ದರ ಲಭ್ಯವಿಲ್ಲ.`,
    priceReport: (crop, mandi, modal, min, max, unit, date, source) =>
      `${mandi} ನಲ್ಲಿ ${crop} (${date}): ಮಾದರಿ ದರ ₹${modal}/${unit} (ಕನಿಷ್ಠ ₹${min} – ಗರಿಷ್ಠ ₹${max}). ಮೂಲ: ${source}.`,
    schemeInfo: (names) => `ರೈತ ಕಲ್ಯಾಣ ಯೋಜನೆಗಳು: ${names}.`,
    grievanceHelp: 'ನೀವು ದೂರು ವಿಭಾಗದಲ್ಲಿ ಸಮಸ್ಯೆಯನ್ನು ದಾಖಲಿಸಬಹುದು (ಇದು ಆಂತರಿಕ ದಾಖಲೆ ಮಾತ್ರ).',
  },
  ml: {
    clarify: 'ദയവായി വിളയുടെ പേര് (ഉദാ. കുരുമുളക്, ഏലം, നെല്ല്, ഉള്ളി) അല്ലെങ്കിൽ മാർക്കറ്റിന്റെ പേര് പറയുക.',
    noOfficialData: (crop, loc) =>
      loc
        ? `${loc} മാർക്കറ്റിൽ ${crop}-ന് നിലവിൽ ഔദ്യോഗിക വില ലഭ്യമല്ല.`
        : `${crop}-ന് നിലവിൽ ഔദ്യോഗിക വില ലഭ്യമല്ല.`,
    priceReport: (crop, mandi, modal, min, max, unit, date, source) =>
      `${mandi}-ൽ ${crop} (${date}): ശരാശരി വില ₹${modal}/${unit} (കുറഞ്ഞത് ₹${min} – കൂടിയത് ₹${max}). ഉറവിടം: ${source}.`,
    schemeInfo: (names) => `കർഷക ക്ഷേമ പദ്ധതികൾ: ${names}.`,
    grievanceHelp: 'നിങ്ങൾക്ക് പരാതി വിഭാഗത്തിൽ വിവരങ്ങൾ രേഖപ്പെടുത്താം (ഇത് പ്ലാറ്റ്‌ഫോമിലെ ആഭ്യന്തര രേഖയാണ്).',
  },
};

function getSuggestions(lang: string): string[] {
  if (lang === 'pa') {
    return [
      'ਖੰਨਾ ਮੰਡੀ ਵਿੱਚ ਕਣਕ ਦਾ ਭਾਅ ਕੀ ਹੈ?',
      'ਸਰ੍ਹੋਂ ਦੀਆਂ ਮੰਡੀਆਂ ਦੀ ਤੁਲਨਾ ਕਰੋ',
      'ਪਿਆਜ਼ ਦਾ ਤਾਜ਼ਾ ਭਾਅ ਦੱਸੋ',
    ];
  }
  if (lang === 'hi') {
    return [
      'खन्ना मंडी में गेहूं का आज का भाव क्या है?',
      'प्याज के भाव की तुलना करें',
      'किसान सम्मान निधि और योजनाओं की जानकारी दें',
    ];
  }
  return [
    'What is the official price of Wheat in Khanna Mandi?',
    'Compare Onion prices across mandis',
    'Show eligible farmer welfare schemes',
  ];
}

export async function buildVoiceResponse(
  queryText: string,
  requestedLanguage?: string,
  startedMs = Date.now(),
): Promise<VoiceQueryResponseDto> {
  const shortLang = (requestedLanguage || 'hi').trim().toLowerCase().slice(0, 2);
  const langKey = LANGUAGE_SUPPORT_MATRIX[shortLang] ? shortLang : 'hi';
  const langMeta = LANGUAGE_SUPPORT_MATRIX[langKey]!;
  const strings = LOCALIZED_STRINGS[langKey] || LOCALIZED_STRINGS.en!;

  const matchedMandis = MANDI_SYNONYMS.filter((m) => m.terms.some((t) => matchesSynonymTerm(queryText, t)));
  const cropScanQuery = stripMandiDisambiguationPhrases(queryText);
  const matchedCropList = CROP_SYNONYMS.filter((c) => c.terms.some((t) => matchesSynonymTerm(cropScanQuery, t)));
  const matchedCrop = matchedCropList[0]?.code || null;

  const isCompareIntent =
    /\b(compare|difference|best mandi|highest|तुलना|अंतर|ਤੁਲਨਾ|तुलना करा|સરખામણી|তুলনা|పోలిక|ஒப்பீடு|ಹೋಲಿಕೆ|താരതമ്യം)\b/i.test(
      queryText,
    );
  const isSchemeIntent =
    /\b(scheme|yojana|kisan|pm-kisan|subsidy|insurance|योजना|बीमा|ਸਕੀਮ|योजनाएं)\b/i.test(queryText);
  const isComplaintIntent =
    /\b(complaint|grievance|weighment|payment delay|शिकायत|तौल|ਸ਼ਿਕਾਇਤ|तक्रार|ફરિયાદ|অভিযোগ)\b/i.test(queryText);

  const entities: Record<string, string> = {};
  if (matchedCropList.length > 0) {
    entities.commodity = matchedCropList.map((c) => c.code).join(', ');
  }
  if (matchedMandis.length > 0) entities.mandi = matchedMandis.map((m) => m.name).join(', ');

  // 1. Complaint / Grievance intent
  if (isComplaintIntent && matchedCropList.length === 0) {
    return {
      transcript: queryText,
      detectedLanguage: langMeta.bcp47,
      languageSupportTier: langMeta.uiCoverage,
      intent: 'GRIEVANCE_GUIDANCE',
      extractedEntities: entities,
      priceRecords: [],
      responseText: strings.grievanceHelp,
      responseTextHi: LOCALIZED_STRINGS.hi!.grievanceHelp,
      responseTextPa: LOCALIZED_STRINGS.pa!.grievanceHelp,
      audioBase64: null,
      source: 'MandiSaathi Grievance Policy',
      reportingDate: null,
      aiServiceStatus: isGnaniConfigured() ? 'GNANI_LIVE' : 'TEXT_AND_BROWSER_SPEECH',
      isLiveGnaniConnected: isGnaniConfigured(),
      engineNotice: isGnaniConfigured() ? 'Gnani AI enabled' : 'Configure GNANI_API_KEY for cloud audio speech synthesis',
      relatedQueries: getSuggestions(langKey),
      backendLatencyMs: Date.now() - startedMs,
    };
  }

  // 2. Scheme intent
  if (isSchemeIntent && matchedCropList.length === 0) {
    const schemes = await marketRepository.listSchemes();
    const topNames = schemes
      .slice(0, 4)
      .map((s) => (langKey === 'hi' ? s.nameHi : langKey === 'pa' ? s.namePa || s.nameEn : s.nameEn))
      .join(', ');
    return {
      transcript: queryText,
      detectedLanguage: langMeta.bcp47,
      languageSupportTier: langMeta.uiCoverage,
      intent: 'GOVERNMENT_SCHEME_INFO',
      extractedEntities: entities,
      priceRecords: [],
      responseText: strings.schemeInfo(topNames),
      responseTextHi: LOCALIZED_STRINGS.hi!.schemeInfo(schemes.slice(0, 4).map((s) => s.nameHi).join(', ')),
      responseTextPa: LOCALIZED_STRINGS.pa!.schemeInfo(schemes.slice(0, 4).map((s) => s.namePa || s.nameEn).join(', ')),
      audioBase64: null,
      source: 'Ministry of Agriculture / Verified Schemes Catalog',
      reportingDate: null,
      aiServiceStatus: isGnaniConfigured() ? 'GNANI_LIVE' : 'TEXT_AND_BROWSER_SPEECH',
      isLiveGnaniConnected: isGnaniConfigured(),
      engineNotice: isGnaniConfigured() ? 'Gnani AI enabled' : 'Text & browser voice active',
      relatedQueries: getSuggestions(langKey),
      backendLatencyMs: Date.now() - startedMs,
    };
  }

  // 3. Ambiguous query (no recognized commodity) -> Explicit clarification rather than fabricated default result
  if (!matchedCrop) {
    return {
      transcript: queryText,
      detectedLanguage: langMeta.bcp47,
      languageSupportTier: langMeta.uiCoverage,
      intent: 'CLARIFICATION_REQUIRED',
      extractedEntities: entities,
      priceRecords: [],
      responseText: strings.clarify,
      responseTextHi: LOCALIZED_STRINGS.hi!.clarify,
      responseTextPa: LOCALIZED_STRINGS.pa!.clarify,
      audioBase64: null,
      source: 'MandiSaathi NLU Clarification',
      reportingDate: null,
      aiServiceStatus: isGnaniConfigured() ? 'GNANI_LIVE' : 'TEXT_AND_BROWSER_SPEECH',
      isLiveGnaniConnected: isGnaniConfigured(),
      engineNotice: 'Please name a specific commodity to fetch verified APMC rates.',
      relatedQueries: getSuggestions(langKey),
      clarificationNeeded: true,
      backendLatencyMs: Date.now() - startedMs,
    };
  }

  // 4. Multi-commodity queries (surface verified rates or honest unavailability per crop without silently dropping #2+)
  if (matchedCropList.length > 1) {
    const requestedCodes = matchedMandis.map((m) => m.code);
    const requestedLabel = matchedMandis.map((m) => m.name).join(', ');
    const combinedRecords: PriceRecordDto[] = [];
    const linesEn: string[] = [];
    const linesHi: string[] = [];
    const linesPa: string[] = [];

    for (const cropItem of matchedCropList.slice(0, 3)) {
      const commodityObj = await marketRepository.getCommodityByCode(cropItem.code);
      const cropEn = commodityObj?.nameEn || cropItem.code;
      const cropHi = commodityObj?.nameHi || cropItem.code;
      const cropPa = commodityObj?.namePa || cropEn;

      const rows = await marketRepository.listPrices({
        commodityCode: cropItem.code,
        includeDemo: false,
      });
      const filtered =
        requestedCodes.length > 0 ? rows.filter((r) => requestedCodes.includes(r.mandiCode)) : rows;

      if (filtered.length === 0) {
        linesEn.push(strings.noOfficialData(cropEn, requestedLabel || undefined));
        linesHi.push(LOCALIZED_STRINGS.hi!.noOfficialData(cropHi, requestedLabel || undefined));
        linesPa.push(LOCALIZED_STRINGS.pa!.noOfficialData(cropPa, requestedLabel || undefined));
      } else {
        const top = filtered[0]!;
        const unitLabel = top.unit === 'KG' ? 'kg' : 'qtl';
        combinedRecords.push(...filtered.slice(0, 2));
        linesEn.push(
          strings.priceReport(
            cropEn,
            top.mandiNameEn,
            top.modalPrice,
            top.minPrice,
            top.maxPrice,
            unitLabel,
            top.priceDate,
            top.dataSource,
          ),
        );
        linesHi.push(
          LOCALIZED_STRINGS.hi!.priceReport(
            top.commodityNameHi,
            top.mandiNameHi,
            top.modalPrice,
            top.minPrice,
            top.maxPrice,
            unitLabel,
            top.priceDate,
            top.dataSource,
          ),
        );
        linesPa.push(
          LOCALIZED_STRINGS.pa!.priceReport(
            top.commodityNamePa || top.commodityNameEn,
            top.mandiNamePa || top.mandiNameEn,
            top.modalPrice,
            top.minPrice,
            top.maxPrice,
            unitLabel,
            top.priceDate,
            top.dataSource,
          ),
        );
      }
    }

    const localizedLines = langKey === 'hi' ? linesHi : langKey === 'pa' ? linesPa : linesEn;
    return {
      transcript: queryText,
      detectedLanguage: langMeta.bcp47,
      languageSupportTier: langMeta.uiCoverage,
      intent: 'MULTI_COMMODITY_PRICE_INQUIRY',
      extractedEntities: entities,
      priceRecords: combinedRecords,
      responseText: localizedLines.join(' '),
      responseTextHi: linesHi.join(' '),
      responseTextPa: linesPa.join(' '),
      audioBase64: null,
      source: combinedRecords[0]?.dataSource || 'Agmarknet / data.gov.in',
      reportingDate: combinedRecords[0]?.priceDate || null,
      aiServiceStatus: isGnaniConfigured() ? 'GNANI_LIVE' : 'TEXT_AND_BROWSER_SPEECH',
      isLiveGnaniConnected: isGnaniConfigured(),
      engineNotice: `Multi-commodity verified lookup (${matchedCropList.map((c) => c.code).join(', ')}).`,
      relatedQueries: getSuggestions(langKey),
      requestedLocationUnavailable: combinedRecords.length === 0 && matchedMandis.length > 0,
      backendLatencyMs: Date.now() - startedMs,
    };
  }

  // 5. Shared Canonical Comparison Path (when comparing markets)
  if (isCompareIntent || matchedMandis.length >= 2) {
    const cmp = await compareMarkets({
      commodityCode: matchedCrop,
      mandiCodes: matchedMandis.map((m) => m.code),
    });
    if (cmp && cmp.records.length > 0) {
      const top = cmp.records[0]!;
      const localized =
        langKey === 'hi'
          ? cmp.summaryHi
          : langKey === 'pa'
          ? cmp.summaryPa
          : langKey === 'en'
          ? cmp.summaryEn
          : strings.priceReport(
              cmp.commodity.nameEn,
              top.mandiNameEn,
              top.modalPrice,
              top.minPrice,
              top.maxPrice,
              top.unit === 'KG' ? 'kg' : 'qtl',
              top.priceDate,
              top.dataSource,
            );
      return {
        transcript: queryText,
        detectedLanguage: langMeta.bcp47,
        languageSupportTier: langMeta.uiCoverage,
        intent: 'MANDI_COMPARISON',
        extractedEntities: entities,
        priceRecords: cmp.records,
        responseText: localized,
        responseTextHi: cmp.summaryHi,
        responseTextPa: cmp.summaryPa,
        audioBase64: null,
        source: top.dataSource,
        reportingDate: cmp.commonDate,
        aiServiceStatus: isGnaniConfigured() ? 'GNANI_LIVE' : 'TEXT_AND_BROWSER_SPEECH',
        isLiveGnaniConnected: isGnaniConfigured(),
        engineNotice: `Canonical comparison across ${cmp.records.length} mandis (${cmp.commonDate}).`,
        relatedQueries: getSuggestions(langKey),
        backendLatencyMs: Date.now() - startedMs,
      };
    }
  }

  // 6. Strict Single-Commodity / Requested-Location Price Lookup (NO silent drop of requested mandi)
  const commodityObj = await marketRepository.getCommodityByCode(matchedCrop);
  const cropDisplay =
    langKey === 'hi'
      ? commodityObj?.nameHi || matchedCrop
      : langKey === 'pa'
      ? commodityObj?.namePa || commodityObj?.nameEn || matchedCrop
      : commodityObj?.nameEn || matchedCrop;

  if (matchedMandis.length > 0) {
    const requestedCodes = matchedMandis.map((m) => m.code);
    const allForRequested = await marketRepository.listPrices({
      commodityCode: matchedCrop,
      includeDemo: false,
    });
    const matchedRows = allForRequested.filter((r) => requestedCodes.includes(r.mandiCode));

    if (matchedRows.length === 0) {
      const requestedLabel = matchedMandis.map((m) => m.name).join(', ');
      return {
        transcript: queryText,
        detectedLanguage: langMeta.bcp47,
        languageSupportTier: langMeta.uiCoverage,
        intent: 'PRICE_INQUIRY',
        extractedEntities: entities,
        priceRecords: [],
        responseText: strings.noOfficialData(cropDisplay, requestedLabel),
        responseTextHi: LOCALIZED_STRINGS.hi!.noOfficialData(commodityObj?.nameHi || matchedCrop, requestedLabel),
        responseTextPa: LOCALIZED_STRINGS.pa!.noOfficialData(commodityObj?.namePa || matchedCrop, requestedLabel),
        audioBase64: null,
        source: 'Agmarknet / data.gov.in (Strict Location Filter)',
        reportingDate: null,
        aiServiceStatus: isGnaniConfigured() ? 'GNANI_LIVE' : 'TEXT_AND_BROWSER_SPEECH',
        isLiveGnaniConnected: isGnaniConfigured(),
        engineNotice: `No official price filing available for ${matchedCrop} in requested location (${requestedLabel}).`,
        relatedQueries: getSuggestions(langKey),
        requestedLocationUnavailable: true,
        backendLatencyMs: Date.now() - startedMs,
      };
    }

    const r = matchedRows[0]!;
    const unitLabel = r.unit === 'KG' ? 'kg' : 'qtl';
    return {
      transcript: queryText,
      detectedLanguage: langMeta.bcp47,
      languageSupportTier: langMeta.uiCoverage,
      intent: 'PRICE_INQUIRY',
      extractedEntities: entities,
      priceRecords: matchedRows.slice(0, 5),
      responseText: strings.priceReport(
        cropDisplay,
        langKey === 'hi' ? r.mandiNameHi : langKey === 'pa' ? r.mandiNamePa || r.mandiNameEn : r.mandiNameEn,
        r.modalPrice,
        r.minPrice,
        r.maxPrice,
        unitLabel,
        r.priceDate,
        r.dataSource,
      ),
      responseTextHi: LOCALIZED_STRINGS.hi!.priceReport(
        r.commodityNameHi,
        r.mandiNameHi,
        r.modalPrice,
        r.minPrice,
        r.maxPrice,
        unitLabel,
        r.priceDate,
        r.dataSource,
      ),
      responseTextPa: LOCALIZED_STRINGS.pa!.priceReport(
        r.commodityNamePa || r.commodityNameEn,
        r.mandiNamePa || r.mandiNameEn,
        r.modalPrice,
        r.minPrice,
        r.maxPrice,
        unitLabel,
        r.priceDate,
        r.dataSource,
      ),
      audioBase64: null,
      source: r.dataSource,
      reportingDate: r.priceDate,
      aiServiceStatus: isGnaniConfigured() ? 'GNANI_LIVE' : 'TEXT_AND_BROWSER_SPEECH',
      isLiveGnaniConnected: isGnaniConfigured(),
      engineNotice: `Official record reported on ${r.priceDate}`,
      relatedQueries: getSuggestions(langKey),
      backendLatencyMs: Date.now() - startedMs,
    };
  }

  // No specific mandi requested: inspect all verified official records for the commodity
  const allRows = await marketRepository.listPrices({
    commodityCode: matchedCrop,
    includeDemo: false,
  });

  if (allRows.length === 0) {
    return {
      transcript: queryText,
      detectedLanguage: langMeta.bcp47,
      languageSupportTier: langMeta.uiCoverage,
      intent: 'PRICE_INQUIRY',
      extractedEntities: entities,
      priceRecords: [],
      responseText: strings.noOfficialData(cropDisplay),
      responseTextHi: LOCALIZED_STRINGS.hi!.noOfficialData(commodityObj?.nameHi || matchedCrop),
      responseTextPa: LOCALIZED_STRINGS.pa!.noOfficialData(commodityObj?.namePa || matchedCrop),
      audioBase64: null,
      source: 'Agmarknet / data.gov.in',
      reportingDate: null,
      aiServiceStatus: isGnaniConfigured() ? 'GNANI_LIVE' : 'TEXT_AND_BROWSER_SPEECH',
      isLiveGnaniConnected: isGnaniConfigured(),
      engineNotice: `No official filings ingested for ${matchedCrop} yet.`,
      relatedQueries: getSuggestions(langKey),
      backendLatencyMs: Date.now() - startedMs,
    };
  }

  const r = allRows[0]!;
  const unitLabel = r.unit === 'KG' ? 'kg' : 'qtl';
  return {
    transcript: queryText,
    detectedLanguage: langMeta.bcp47,
    languageSupportTier: langMeta.uiCoverage,
    intent: 'PRICE_INQUIRY',
    extractedEntities: entities,
    priceRecords: allRows.slice(0, 5),
    responseText: strings.priceReport(
      cropDisplay,
      langKey === 'hi' ? r.mandiNameHi : langKey === 'pa' ? r.mandiNamePa || r.mandiNameEn : r.mandiNameEn,
      r.modalPrice,
      r.minPrice,
      r.maxPrice,
      unitLabel,
      r.priceDate,
      r.dataSource,
    ),
    responseTextHi: LOCALIZED_STRINGS.hi!.priceReport(
      r.commodityNameHi,
      r.mandiNameHi,
      r.modalPrice,
      r.minPrice,
      r.maxPrice,
      unitLabel,
      r.priceDate,
      r.dataSource,
    ),
    responseTextPa: LOCALIZED_STRINGS.pa!.priceReport(
      r.commodityNamePa || r.commodityNameEn,
      r.mandiNamePa || r.mandiNameEn,
      r.modalPrice,
      r.minPrice,
      r.maxPrice,
      unitLabel,
      r.priceDate,
      r.dataSource,
    ),
    audioBase64: null,
    source: r.dataSource,
    reportingDate: r.priceDate,
    aiServiceStatus: isGnaniConfigured() ? 'GNANI_LIVE' : 'TEXT_AND_BROWSER_SPEECH',
    isLiveGnaniConnected: isGnaniConfigured(),
    engineNotice: `Verified record reported on ${r.priceDate}`,
    relatedQueries: getSuggestions(langKey),
    backendLatencyMs: Date.now() - startedMs,
  };
}
