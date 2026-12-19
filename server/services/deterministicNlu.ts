import type { NluExtractionOutput } from '../integrations/geminiClient.ts';
import type { IntakeSlotConfig, JourneyConfig } from '../types/serviceTypes.ts';

export interface DeterministicNluResult {
  matched: boolean;
  sufficientWithoutLlm: boolean;
  data: NluExtractionOutput;
  reason: string;
}

interface AliasRule {
  canonical: string;
  patterns: RegExp[];
}

const STATE_ALIASES: AliasRule[] = [
  { canonical: 'Punjab', patterns: [/\bpunjab\b/i, /पंजाब/u, /ਪੰਜਾਬ/u] },
  { canonical: 'Haryana', patterns: [/\bharyana\b/i, /हरियाणा/u, /ਹਰਿਆਣਾ/u] },
  { canonical: 'Rajasthan', patterns: [/\brajasthan\b/i, /राजस्थान/u] },
  { canonical: 'Uttar Pradesh', patterns: [/\buttar\s+pradesh\b/i, /\bup\b/i, /उत्तर\s+प्रदेश/u, /यूपी/u] },
  { canonical: 'Madhya Pradesh', patterns: [/\bmadhya\s+pradesh\b/i, /\bmp\b/i, /मध्य\s+प्रदेश/u, /एमपी/u] },
  { canonical: 'Gujarat', patterns: [/\bgujarat\b/i, /गुजरात/u] },
  { canonical: 'Maharashtra', patterns: [/\bmaharashtra\b/i, /महाराष्ट्र/u] },
  { canonical: 'Bihar', patterns: [/\bbihar\b/i, /बिहार/u] },
  { canonical: 'Karnataka', patterns: [/\bkarnataka\b/i, /कर्नाटक/u] },
  { canonical: 'Telangana', patterns: [/\btelangana\b/i, /तेलंगाना/u] },
  { canonical: 'Andhra Pradesh', patterns: [/\bandhra\s+pradesh\b/i, /आंध्र\s+प्रदेश/u] },
  { canonical: 'Tamil Nadu', patterns: [/\btamil\s+nadu\b/i, /तमिलनाडु/u] },
  { canonical: 'West Bengal', patterns: [/\bwest\s+bengal\b/i, /पश्चिम\s+बंगाल/u] },
  { canonical: 'Odisha', patterns: [/\bodisha\b/i, /ओडिशा/u] },
];

const DISTRICT_ALIASES: AliasRule[] = [
  { canonical: 'Ludhiana', patterns: [/\bludhiana\b/i, /लुधियाना/u, /ਲੁਧਿਆਣਾ/u] },
  { canonical: 'Khanna', patterns: [/\bkhanna\b/i, /खन्ना/u, /ਖੰਨਾ/u] },
  { canonical: 'Patiala', patterns: [/\bpatiala\b/i, /पटियाला/u, /ਪਟਿਆਲਾ/u] },
  { canonical: 'Amritsar', patterns: [/\bamritsar\b/i, /अमृतसर/u, /ਅੰਮ੍ਰਿਤਸਰ/u] },
  { canonical: 'Jalandhar', patterns: [/\bjalandhar\b/i, /जालंधर/u, /ਜਲੰਧਰ/u] },
  { canonical: 'Bathinda', patterns: [/\bbathinda\b/i, /बठिंडा/u, /ਬਠਿੰਡਾ/u] },
  { canonical: 'Sangrur', patterns: [/\bsangrur\b/i, /संगरूर/u, /ਸੰਗਰੂਰ/u] },
  { canonical: 'Moga', patterns: [/\bmoga\b/i, /मोगा/u, /ਮੋਗਾ/u] },
  { canonical: 'Ferozepur', patterns: [/\bferozepur\b/i, /फिरोजपुर/u, /ਫ਼ਿਰੋਜ਼ਪੁਰ/u] },
  { canonical: 'Karnal', patterns: [/\bkarnal\b/i, /करनाल/u] },
  { canonical: 'Hisar', patterns: [/\bhisar\b/i, /हिसार/u] },
  { canonical: 'Sirsa', patterns: [/\bsirsa\b/i, /सिरसा/u] },
  { canonical: 'Ambala', patterns: [/\bambala\b/i, /अंबाला/u] },
  { canonical: 'Rohtak', patterns: [/\brohtak\b/i, /रोहतक/u] },
  { canonical: 'Jodhpur', patterns: [/\bjodhpur\b/i, /जोधपुर/u] },
  { canonical: 'Jaipur', patterns: [/\bjaipur\b/i, /जयपुर/u] },
  { canonical: 'Kota', patterns: [/\bkota\b/i, /कोटा/u] },
  { canonical: 'Bikaner', patterns: [/\bbikaner\b/i, /बीकानेर/u] },
  { canonical: 'Alwar', patterns: [/\balwar\b/i, /अलवर/u] },
  { canonical: 'Sri Ganganagar', patterns: [/\bganganagar\b/i, /गंगानगर/u] },
  { canonical: 'Indore', patterns: [/\bindore\b/i, /इंदौर/u] },
  { canonical: 'Ujjain', patterns: [/\bujjain\b/i, /उज्जैन/u] },
  { canonical: 'Bhopal', patterns: [/\bbhopal\b/i, /भोपाल/u] },
  { canonical: 'Jabalpur', patterns: [/\bjabalpur\b/i, /जबलपुर/u] },
  { canonical: 'Agra', patterns: [/\bagra\b/i, /आगरा/u] },
  { canonical: 'Lucknow', patterns: [/\blucknow\b/i, /लखनऊ/u] },
  { canonical: 'Meerut', patterns: [/\bmeerut\b/i, /मेरठ/u] },
  { canonical: 'Kanpur', patterns: [/\bkanpur\b/i, /कानपुर/u] },
  { canonical: 'Varanasi', patterns: [/\bvaranasi\b/i, /वाराणसी/u] },
  { canonical: 'Patna', patterns: [/\bpatna\b/i, /पटना/u] },
  { canonical: 'Nashik', patterns: [/\bnashik\b/i, /नासिक/u] },
  { canonical: 'Pune', patterns: [/\bpune\b/i, /पुणे/u] },
  { canonical: 'Rajkot', patterns: [/\brajkot\b/i, /राजकोट/u] },
];

const CROP_ALIASES: Array<AliasRule & { keyword: string }> = [
  { canonical: 'Wheat', keyword: 'wheat procurement', patterns: [/\bwheat\b/i, /\bgehu[n]?\b/i, /\bkanak\b/i, /गेहूं/u, /गेहूँ/u, /कनक/u, /ਕਣਕ/u] },
  { canonical: 'Paddy', keyword: 'paddy procurement', patterns: [/\bpaddy\b/i, /\bdhan\b/i, /\bjhona\b/i, /\bbasmati\b/i, /धान/u, /ਝੋਨਾ/u] },
  { canonical: 'Mustard', keyword: 'mustard procurement', patterns: [/\bmustard\b/i, /\bsarson\b/i, /सरसों/u, /ਸਰ੍ਹੋਂ/u] },
  { canonical: 'Gram', keyword: 'gram chana procurement', patterns: [/\bchana\b/i, /\bgram\b/i, /चना/u, /ਛੋਲੇ/u] },
  { canonical: 'Cotton', keyword: 'cotton procurement', patterns: [/\bcotton\b/i, /\bkapas\b/i, /\bnarma\b/i, /कपास/u, /ਨਰਮਾ/u] },
  { canonical: 'Maize', keyword: 'maize procurement', patterns: [/\bmaize\b/i, /\bmakka\b/i, /मक्का/u, /ਮੱਕੀ/u] },
  { canonical: 'Soyabean', keyword: 'soyabean procurement', patterns: [/\bsoya(?:bean)?\b/i, /सोयाबीन/u] },
  { canonical: 'Bajra', keyword: 'bajra procurement', patterns: [/\bbajra\b/i, /बाजरा/u] },
  { canonical: 'Moong', keyword: 'moong procurement', patterns: [/\bmoong\b/i, /मूंग/u] },
];

const OWNER_PATTERNS = [
  /\bowner\b/i,
  /\bi\s+own\s+(?:the|this|my|our)?\s*(?:land|farm|field|plot)\b/i,
  /\bwe\s+own\s+(?:the|this|my|our)?\s*(?:land|farm|field|plot)\b/i,
  /\bmy\s+own\s+(?:land|farm|field|plot)\b/i,
  /\bown\s+(?:land|farm|field)\b/i,
  /\bland\s+is\s+(?:in\s+my\s+name|mine|owned\s+by\s+me)\b/i,
  /\bapni\s+(?:zameen|zamin|jameen|kheti)\b/i,
  /\bmeri\s+(?:khud\s+ki\s+|apni\s+)?(?:zameen|zamin|jameen)\b/i,
  /\bkhud\s+ki\s+(?:zameen|zamin|jameen)\b/i,
  /\b(?:main|mai)\s+apni\s+(?:zameen|zamin|jameen)\s+par\s+kheti\b/i,
  /\bjamabandi\b/i,
  /\bkhatauni\b/i,
  /जमीन\s+मेरी\s+(?:अपनी\s+)?है/u,
  /ज़मीन\s+मेरी\s+(?:अपनी\s+)?है/u,
  /मेरी\s+(?:अपनी|खुद\s+की)\s*(?:जमीन|ज़मीन|भूमि)/u,
  /अपनी\s+(?:जमीन|ज़मीन|भूमि)/u,
  /खुद\s+की\s+(?:जमीन|ज़मीन|भूमि)/u,
  /स्वयं\s+की\s+(?:भूमि|जमीन|ज़मीन)/u,
  /मेरे\s+नाम\s+(?:पर\s+)?(?:जमीन|ज़मीन|भूमि)/u,
  /मालिक/u,
  /ਮੇਰੀ\s+ਆਪਣੀ\s+(?:ਜ਼ਮੀਨ|ਜਮੀਨ)/u,
  /ਆਪਣੀ\s+(?:ਜ਼ਮੀਨ|ਜਮੀਨ)/u,
  /ਮੈਂ\s+ਆਪਣੀ\s+(?:ਜ਼ਮੀਨ|ਜਮੀਨ)/u,
  /ਮੇਰੇ\s+ਨਾਂ\s+(?:ਤੇ|ਉੱਤੇ)\s+(?:ਜ਼ਮੀਨ|ਜਮੀਨ)/u,
];

const OWNER_NEGATION_PATTERNS = [
  /\b(?:do\s+not|don't|dont|not)\s+own\s+(?:the|this|my)?\s*(?:land|farm|field)\b/i,
  /\bnot\s+(?:my\s+)?own\s+land\b/i,
  /\b(?:apni|khud\s+ki)\s+(?:zameen|zamin|jameen)\s+(?:nahi|nahin|nai)\b/i,
  /(?:अपनी|मेरी)\s*(?:जमीन|ज़मीन)\s*नहीं/u,
  /(?:जमीन|ज़मीन)\s*मेरी\s*नहीं/u,
  /(?:ਆਪਣੀ|ਮੇਰੀ)\s*(?:ਜ਼ਮੀਨ|ਜਮੀਨ)\s*ਨਹੀਂ/u,
];

const FAMILY_OWNERSHIP_AMBIGUOUS_PATTERNS = [
  /\b(?:belongs?|belonging)\s+to\s+(?:my|our)\s+(?:family|father|parents|grandfather|brother|uncle|relative|joint\s+family)\b/i,
  /\b(?:family|ancestral|joint|father'?s?|parents'?|grandfather'?s?)\s+(?:land|farm|field|property)\b/i,
  /\bin\s+my\s+(?:father'?s?|mother'?s?|brother'?s?|family'?s?|grandfather'?s?|parents'?)\s+name\b/i,
  /\b(?:parivar|parivaar|pitaji|pita|bapu|ghar\s+walon|dada)\s+ki\s+(?:zameen|zamin|jameen)\b/i,
  /(?:परिवार|पिताजी|पिता|दादा|भाई|खानदान|पुश्तैनी)\s*(?:की|के\s+नाम)?\s*(?:जमीन|ज़मीन|भूमि)/u,
  /(?:जमीन|ज़मीन)\s*(?:मेरे\s+)?(?:परिवार|पिताजी|पिता|दादा|भाई)\s*(?:की|के\s+नाम)/u,
  /(?:ਪਰਿਵਾਰ|ਪਿਤਾ(?:\s*ਜੀ)?|ਦਾਦਾ(?:\s*ਜੀ)?|ਭਰਾ)\s*(?:ਦੀ|ਦੇ\s+ਨਾਂ)\s*(?:ਜ਼ਮੀਨ|ਜਮੀਨ)/u,
];

const TENANT_PATTERNS = [
  /\btenant\b/i,
  /\blease[d]?\b/i,
  /\brent(?:ed|al)?\s+(?:land|farm|field)\b/i,
  /\bshare\s*crop(?:per|ping)?\b/i,
  /\bthek[ae]\b/i,
  /\bbatai\b/i,
  /\bkiray[ae]\b/i,
  /\b(?:zameen|zamin|jameen)\s+(?:theke|kiraye|batai)\s+par\b/i,
  /(?:जमीन|ज़मीन)\s*(?:किराये|किराए|ठेके|बटाई|पट्टे)\s*पर/u,
  /किराये/u,
  /किराए/u,
  /ठेके/u,
  /ठेका/u,
  /बटाई/u,
  /पट्टे/u,
  /ਠੇਕੇ/u,
  /ਪੱਟੇ/u,
  /ਬਟਾਈ/u,
  /ਕਿਰਾਏ/u,
];

const YES_PATTERNS = [
  /^(?:yes|yeah|yep|haan|ha|hanji|ji\s*haan|ji\s*hai|ready|available|hai|done|confirm|confirmed|ok|okay|हाँ|हां|जी\s*हाँ|तैयार\s*है|उपलब्ध\s*है|ਹਾਂ|ਜੀ\s*ਹਾਂ|ਤਿਆਰ\s*ਹੈ)[.!।,\s]*$/iu,
];

const NO_PATTERNS = [
  /^(?:no|nope|nahi|nahin|not\s+ready|missing|nai|नहीं|ना|नहीं\s*है|नहीं\s*बना|ਨਹੀਂ|ਨਹੀਂ\s*ਹੈ)[.!।,\s]*$/iu,
];

const ESCALATION_PATTERNS = [
  /\bhuman\b/i,
  /\bhelpdesk\b/i,
  /\boperator\b/i,
  /\bcsc\b/i,
  /\bofficer\b/i,
  /\bescalat/i,
  /मानव\s+सहायता/u,
  /सहायता\s+केंद्र/u,
  /अधिकारी/u,
  /हेल्पडेस्क/u,
  /किसी\s+व्यक्ति\s+से/u,
  /ਮਦਦ\s+ਕੇਂਦਰ/u,
  /ਮਨੁੱਖੀ\s+ਮਦਦ/u,
];

const OUT_OF_SCOPE_PATTERNS = [
  /\bcricket\b/i,
  /\bipl\b/i,
  /\bhoroscope\b/i,
  /\bpassport\b/i,
  /\bflight\b/i,
  /\btrain\s+ticket\b/i,
  /\bmovie\b/i,
  /\bweather\s+forecast\b/i,
  /मौसम\s+कैसा/u,
  /क्रिकेट/u,
  /पासपोर्ट/u,
];

const QUESTION_PATTERNS = [
  /\?/,
  /\b(what|which|when|where|how|why|documents?|required|deadline|mandatory|optional|fee|charges?)\b/i,
  /(क्या|कौन|कैसे|क्यों|कब|दस्तावेज|कागज|कागज़|अंतिम\s*तिथि|जरूरी)/u,
  /(ਕੀ|ਕਿਹੜੇ|ਕਿਵੇਂ|ਕਦੋਂ|ਦਸਤਾਵੇਜ਼|ਕਾਗਜ਼|ਜ਼ਰੂਰੀ)/u,
];

export const AUTHORITY_BOUNDARY_PATTERNS = [
  /\b(?:am\s+i|is\s+it|will\s+i\s+be)\s+(?:definitely|guaranteed|certainly|100%\s*)?(?:eligible|approved|accepted|selected)\b/i,
  /\b(?:guarantee|guaranteed|definitely\s+approved|definitely\s+eligible|confirm\s+my\s+eligibility|approve\s+my\s+application)\b/i,
  /(?:क्या\s+मैं\s+(?:पक्का|निश्चित|जरूर)\s+पात्र|पात्रता\s+की\s+गारंटी|मंजूरी\s+की\s+गारंटी|पक्का\s+मंजूर)/u,
  /(?:ਕੀ\s+ਮੈਂ\s+ਪੱਕਾ\s+ਯੋਗ|ਮਨਜ਼ੂਰੀ\s+ਦੀ\s+ਗਾਰੰਟੀ)/u,
];

const CORRECTION_PATTERNS = [
  /\b(change|correct|update|wrong|mistake|actually)\b/i,
  /(गलत|बदल|सुधार|सही\s*कर)/u,
  /(ਗਲਤ|ਬਦਲ)/u,
];

function detectLanguageScript(text: string, fallbackLang: string): string {
  if (/[\u0A00-\u0A7F]/u.test(text)) return 'pa';
  if (/[\u0900-\u097F]/u.test(text)) return 'hi';
  return fallbackLang.slice(0, 5) || 'en';
}

function buildKeywordsFromTextAndSlots(
  text: string,
  slots: Record<string, string | number | boolean | null>,
): string[] {
  const kw = new Set<string>();
  if (slots.cultivatorType === 'OWNER') kw.add('Jamabandi');
  if (slots.cultivatorType === 'TENANT_LEASE') kw.add('lease consent');
  if (typeof slots.cropType === 'string') kw.add(slots.cropType.toLowerCase());
  if (/aadhaar|आधार|ਆਧਾਰ/i.test(text)) kw.add('Aadhaar OTP');
  if (/bank|खाता|बैंक|ਖਾਤਾ|dbt|npci/i.test(text)) kw.add('DBT seeded bank account');
  if (/land|jamabandi|khatauni|khasra|जमीन|जमाबंदी|खतौनी|ਜ਼ਮੀਨ/i.test(text)) kw.add('land record');
  if (/lease|tenant|theka|batai|ठेका|किराये|पट्टे|ਠੇਕੇ/i.test(text)) kw.add('written lease agreement');
  if (/register|registration|portal|deadline|रजिस्ट्रेशन|पंजीकरण|अंतिम/i.test(text)) kw.add('registration eligibility');
  if (kw.size === 0) kw.add('procurement readiness documents');
  return Array.from(kw).slice(0, 6);
}

/**
 * Deterministic zero-cost multilingual NLU extractor for Hindi, Punjabi, Hinglish, and English.
 * Runs BEFORE Gemini NLU so routine intake turns, simple questions, escalations, and off-topic
 * messages never spend LLM tokens/quota and continue working offline/without GEMINI_API_KEY.
 */
export function tryDeterministicNlu(input: {
  redactedUserText: string;
  language: string;
  journey: JourneyConfig;
  expectedNextSlot: IntakeSlotConfig | null;
}): DeterministicNluResult {
  const text = input.redactedUserText.normalize('NFC').trim();
  const detectedLang = detectLanguageScript(text, input.language);
  const allowedKeys = new Set(input.journey.intakeSlots.map((s) => s.slotKey));

  const extractedSlots: Record<string, string | number | boolean | null> = {};
  let ambiguityDetected = false;
  let ambiguityReason: string | null = null;

  // Detect out-of-scope first when not mentioning any service slots
  const isOutOfScope =
    OUT_OF_SCOPE_PATTERNS.some((p) => p.test(text)) &&
    !/(msp|procurement|mandi|wheat|paddy|farmer|किसान|खरीद|मंडी|ਕਿਸਾਨ|ਮੰਡੀ)/i.test(text);

  if (isOutOfScope) {
    return {
      matched: true,
      sufficientWithoutLlm: true,
      reason: 'Deterministic out-of-scope pattern matched.',
      data: {
        intentSupported: false,
        intentCategory: 'OUT_OF_SCOPE',
        detectedLanguageCode: detectedLang,
        extractedSlots: {},
        englishSearchKeywords: [],
        ambiguityDetected: false,
        ambiguityReason: null,
      },
    };
  }

  if (ESCALATION_PATTERNS.some((p) => p.test(text))) {
    return {
      matched: true,
      sufficientWithoutLlm: true,
      reason: 'Deterministic human escalation request matched.',
      data: {
        intentSupported: true,
        intentCategory: 'REQUEST_HUMAN_ESCALATION',
        detectedLanguageCode: detectedLang,
        extractedSlots: {},
        englishSearchKeywords: ['escalation helpdesk CSC'],
        ambiguityDetected: false,
        ambiguityReason: null,
      },
    };
  }

  // Extract State
  if (allowedKeys.has('state')) {
    for (const rule of STATE_ALIASES) {
      if (rule.patterns.some((p) => p.test(text))) {
        extractedSlots.state = rule.canonical;
        break;
      }
    }
  }

  // Extract District
  if (allowedKeys.has('district')) {
    for (const rule of DISTRICT_ALIASES) {
      if (rule.patterns.some((p) => p.test(text))) {
        extractedSlots.district = rule.canonical;
        break;
      }
    }
    if (!extractedSlots.district) {
      // Check explicit phrasing like "jila Sangrur", "district Moga", "Moga district"
      const m1 = text.match(/(?:district|jila|zila|जिला|ज़िला|ਜ਼ਿਲ੍ਹਾ)\s+([\p{L}]{3,28})/iu);
      const m2 = text.match(/([\p{L}]{3,28})\s+(?:district|jila|zila|जिला|ज़िला|ਜ਼ਿਲ੍ਹਾ)/iu);
      const candidate = (m1?.[1] || m2?.[1] || '').trim();
      if (candidate) {
        extractedSlots.district = candidate;
      } else if (
        input.expectedNextSlot?.slotKey === 'district' &&
        !QUESTION_PATTERNS.some((p) => p.test(text)) &&
        text.split(/\s+/).length <= 3 &&
        !/\d/.test(text) &&
        !extractedSlots.state
      ) {
        extractedSlots.district = text.replace(/[.!।,]/g, '').trim().slice(0, 50);
      }
    }
  }

  // Extract Crop Type
  if (allowedKeys.has('cropType')) {
    for (const rule of CROP_ALIASES) {
      if (rule.patterns.some((p) => p.test(text))) {
        extractedSlots.cropType = rule.canonical;
        break;
      }
    }
  }

  // Extract Cultivator Type (never auto-confirm OWNER from negated phrases, consent phrases, or ambiguous family ownership)
  if (allowedKeys.has('cultivatorType')) {
    const textWithoutConsentPhrase = text
      .replace(/\b(?:land)?owner(?:'s)?\s+consent/gi, ' ')
      .replace(/मालिक\s+का\s+सहमति/gu, ' ')
      .replace(/ਜ਼ਮੀਨ\s+ਮਾਲਕ\s+ਦਾ\s+ਸਹਿਮਤੀ/gu, ' ');
    const isOwnerNegated = OWNER_NEGATION_PATTERNS.some((p) => p.test(textWithoutConsentPhrase));
    const isFamilyAmbiguous = FAMILY_OWNERSHIP_AMBIGUOUS_PATTERNS.some((p) => p.test(text));
    const isOwner = !isOwnerNegated && OWNER_PATTERNS.some((p) => p.test(textWithoutConsentPhrase));
    const isTenant = TENANT_PATTERNS.some((p) => p.test(text));

    if (isFamilyAmbiguous && !isTenant) {
      // Do NOT auto-confirm legal OWNER when land belongs to family/parents/joint title
      ambiguityDetected = true;
      ambiguityReason =
        detectedLang.startsWith('hi')
          ? 'जमीन परिवार के नाम होने पर यह स्पष्ट नहीं है कि वर्तमान आवेदक के नाम कानूनी जमाबंदी/खतौनी है या पारिवारिक सहमति/पट्टा चाहिए। कृपया स्पष्ट चुनें।'
          : detectedLang.startsWith('pa')
          ? 'ਜ਼ਮੀਨ ਪਰਿਵਾਰ ਦੇ ਨਾਂ ਹੋਣ ਕਰਕੇ ਇਹ ਸਪੱਸ਼ਟ ਨਹੀਂ ਕਿ ਤੁਹਾਡੇ ਨਾਂ ਕਾਨੂੰਨੀ ਮਲਕੀਅਤ ਹੈ ਜਾਂ ਸਹਿਮਤੀ/ਠੇਕਾ ਲੋੜੀਂਦਾ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਸਪੱਸ਼ਟ ਚੁਣੋ।'
          : 'Because the land belongs to your family, we cannot assume legal ownership in your name. Please confirm whether the land record is in your own name or whether you cultivate under family consent / lease.';
    } else if (isOwner && !isTenant) {
      extractedSlots.cultivatorType = 'OWNER';
    } else if (isTenant && !isOwner) {
      extractedSlots.cultivatorType = 'TENANT_LEASE';
    } else if (isOwner && isTenant) {
      ambiguityDetected = true;
      ambiguityReason =
        detectedLang.startsWith('hi')
          ? 'आपने अपनी जमीन और किराए/ठेके दोनों का उल्लेख किया। कृपया मुख्य श्रेणी चुनें।'
          : detectedLang.startsWith('pa')
          ? 'ਤੁਸੀਂ ਆਪਣੀ ਅਤੇ ਠੇਕੇ ਵਾਲੀ ਦੋਵੇਂ ਜ਼ਮੀਨਾਂ ਦਾ ਜ਼ਿਕਰ ਕੀਤਾ। ਕਿਰਪਾ ਕਰਕੇ ਇੱਕ ਚੁਣੋ।'
          : 'You mentioned both owned and rented/leased land. Please confirm which land applies to this registration.';
    } else if (isOwnerNegated && !isTenant) {
      ambiguityDetected = true;
      ambiguityReason =
        detectedLang.startsWith('hi')
          ? 'क्या आप किराए/ठेके/बटाई की जमीन पर खेती करते हैं?'
          : detectedLang.startsWith('pa')
          ? 'ਕੀ ਤੁਸੀਂ ਠੇਕੇ ਜਾਂ ਕਿਰਾਏ ਦੀ ਜ਼ਮੀਨ ਉੱਤੇ ਖੇਤੀ ਕਰਦੇ ਹੋ?'
          : 'Since the land is not in your own name, do you cultivate rented, leased, or sharecropped land?';
    }
  }

  // Generic configurable enum matching for organizer-defined alternate journeys (zero hardcoding)
  for (const slot of input.journey.intakeSlots) {
    if (extractedSlots[slot.slotKey] !== undefined) continue;
    if (slot.valueType === 'enum' && Array.isArray(slot.enumValues) && slot.slotKey !== 'cultivatorType') {
      const lower = text.toLowerCase();
      for (const val of slot.enumValues) {
        const readable = val.replace(/[_-]+/g, ' ').toLowerCase();
        if (readable.length >= 2 && new RegExp(`\\b${readable.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower)) {
          extractedSlots[slot.slotKey] = val;
          break;
        }
      }
    }
  }

  // Explicit contextual boolean slots (when user directly confirms/denies expected boolean slot)
  const expected = input.expectedNextSlot;
  if (expected && expected.valueType === 'boolean' && allowedKeys.has(expected.slotKey)) {
    if (YES_PATTERNS.some((p) => p.test(text))) {
      extractedSlots[expected.slotKey] = true;
    } else if (NO_PATTERNS.some((p) => p.test(text))) {
      extractedSlots[expected.slotKey] = false;
    }
  }

  // Explicit named boolean slots even across multi-slot statements (clause-scoped polarity)
  const isQuestion = QUESTION_PATTERNS.some((p) => p.test(text));
  if (!isQuestion) {
    const contrastSegments = text
      .split(/[,;.।?!]+|\b(?:but|par|per|lekin)\b|परन्तु|लेकिन|पर|ਪਰ/iu)
      .map((s) => s.trim())
      .filter(Boolean);
    const fullTextNegated = /(\bnot\s+ready\b|\bnot\s+seeded\b|\bmissing\b|\bno\s+otp\b|\boral\b|\bverbal\b|\bnahi\b|नहीं|मौखिक|ਨਹੀਂ)/i.test(
      text,
    );
    const fullTextPositive = /(\bready\b|\bseeded\b|\blinked\b|\bwritten\b|\byes\b|\bhaan\b|\bhai\b|\bhain\b|है|हैं|तैयार|उपलब्ध|लिखित|ਹਾਂ|ਹੈ)/i.test(
      text,
    );

    const resolveDocSlotStatus = (keywordRegex: RegExp): boolean | undefined => {
      const matchedSegments = contrastSegments.filter((seg) => keywordRegex.test(seg));
      if (matchedSegments.length === 0) return undefined;
      for (const seg of matchedSegments) {
        if (/(\bnot\s+ready\b|\bnot\s+seeded\b|\bmissing\b|\bno\s+otp\b|\bno\s+|\boral\b|\bverbal\b|\bnahi\b|नहीं|मौखिक|ਨਹੀਂ)/i.test(seg)) {
          return false;
        }
        if (/(\bready\b|\bseeded\b|\blinked\b|\bwritten\b|\byes\b|\bhaan\b|\bhai\b|\bhain\b|है|हैं|तैयार|उपलब्ध|लिखित|मेरे\s+पास|ਹਾਂ|ਹੈ)/i.test(seg)) {
          return true;
        }
      }
      if (!fullTextNegated && fullTextPositive) {
        return true;
      }
      return undefined;
    };

    if (allowedKeys.has('hasAadhaarLinkedMobileReady')) {
      const v = resolveDocSlotStatus(/(aadhaar|aadhar|otp|मोबाइल|आधार|ਆਧਾਰ)/i);
      if (v !== undefined) extractedSlots.hasAadhaarLinkedMobileReady = v;
    }
    if (allowedKeys.has('hasLandRecordCopyReady')) {
      const v = resolveDocSlotStatus(
        /(jamabandi|khatauni|land\s+record|fard|जमाबंदी|खतौनी|फ़र्द|जमीन\s+का\s+रिकॉर्ड|ज़मीन\s+का\s+रिकॉर्ड|भूमि\s+अभिलेख|जमीन\s+के\s+कागज|ਫਰਦ|ਜਮਾਂਬੰਦੀ|ਜ਼ਮੀਨ\s+ਦਾ\s+ਰਿਕਾਰਡ)/i,
      );
      if (v !== undefined) extractedSlots.hasLandRecordCopyReady = v;
    }
    const leaseSlotKey = allowedKeys.has('hasOwnerConsentLeaseDocReady')
      ? 'hasOwnerConsentLeaseDocReady'
      : allowedKeys.has('hasWrittenLeaseOrConsentReady')
      ? 'hasWrittenLeaseOrConsentReady'
      : null;
    if (leaseSlotKey) {
      const v = resolveDocSlotStatus(
        /(lease\s+(?:agreement|letter|doc)|written\s+lease|consent|agreement|सहमति|पट्टा|ਠੇਕਾ\s*ਨਾਮਾ|ਸਹਿਮਤੀ\s*ਪੱਤਰ)/i,
      );
      if (v !== undefined) extractedSlots[leaseSlotKey] = v;
    }
    if (allowedKeys.has('hasAadhaarSeededBankAccountReady')) {
      const mentionsBank = /(bank|passbook|dbt|npci|account|बैंक|पासबुक|खाता|ਖਾਤਾ|ਬੈਂਕ|ਪਾਸਬੁੱਕ)/i.test(text);
      const mentionsDbtOrSeeding =
        /(dbt|npci|seed(?:ed|ing)?|aadhaar[\s-]*(?:linked|seeded)|aadhar[\s-]*(?:linked|seeded)|आधार\s*(?:से\s*)?(?:जुड़ा|लिंक|सीड)|ਸੀਡ|ਆਧਾਰ\s*ਨਾਲ\s*ਜੁੜਿਆ)/i.test(
          text,
        );
      if (mentionsBank && mentionsDbtOrSeeding) {
        const v = resolveDocSlotStatus(
          /(dbt|npci|seed(?:ed|ing)?|bank|passbook|account|बैंक|पासबुक|खाता|ਖਾਤਾ|ਬੈਂਕ|ਪਾਸਬੁੱਕ)/i,
        );
        if (v !== undefined) extractedSlots.hasAadhaarSeededBankAccountReady = v;
      } else if (mentionsBank && !mentionsDbtOrSeeding) {
        // Explicit distinction: bank passbook possession alone does NOT confirm DBT/NPCI seeding
        const explicitBankNeg = resolveDocSlotStatus(/(bank|passbook|account|बैंक|पासबुक|खाता|ਖਾਤਾ|ਬੈਂਕ|ਪਾਸਬੁੱਕ)/i);
        if (explicitBankNeg === false) {
          extractedSlots.hasAadhaarSeededBankAccountReady = false;
        } else {
          ambiguityDetected = true;
          ambiguityReason =
            detectedLang.startsWith('hi')
              ? 'केवल बैंक पासबुक होना DBT/NPCI सीडिंग की पुष्टि नहीं करता। क्या आपका बैंक खाता आधार से DBT-सीडेड है?'
              : detectedLang.startsWith('pa')
              ? 'ਸਿਰਫ਼ ਬੈਂਕ ਪਾਸਬੁੱਕ ਹੋਣਾ DBT/NPCI ਸੀਡਿੰਗ ਦੀ ਪੁਸ਼ਟੀ ਨਹੀਂ ਕਰਦਾ। ਕੀ ਤੁਹਾਡਾ ਬੈਂਕ ਖਾਤਾ ਆਧਾਰ ਨਾਲ DBT-ਸੀਡ ਹੈ?'
              : 'Having a bank passbook does not automatically confirm DBT/NPCI seeding. Please confirm whether your bank account is Aadhaar/DBT-seeded.';
        }
      }
    }
  }

  const slotCount = Object.keys(extractedSlots).length;
  const isCorrection = CORRECTION_PATTERNS.some((p) => p.test(text));
  const keywords = buildKeywordsFromTextAndSlots(text, extractedSlots);

  if (isQuestion) {
    return {
      matched: true,
      sufficientWithoutLlm: true,
      reason: 'Deterministic requirement question detected.',
      data: {
        intentSupported: true,
        intentCategory: 'ASK_REQUIREMENT_QUESTION',
        detectedLanguageCode: detectedLang,
        extractedSlots,
        englishSearchKeywords: keywords,
        ambiguityDetected: false,
        ambiguityReason: null,
      },
    };
  }

  if (ambiguityDetected) {
    return {
      matched: true,
      sufficientWithoutLlm: true,
      reason: 'Deterministic ambiguity guard triggered — explicit citizen clarification required.',
      data: {
        intentSupported: true,
        intentCategory: isCorrection ? 'CORRECT_FACT' : 'START_OR_CONTINUE_JOURNEY',
        detectedLanguageCode: detectedLang,
        extractedSlots,
        englishSearchKeywords: keywords,
        ambiguityDetected: true,
        ambiguityReason,
      },
    };
  }

  if (slotCount > 0) {
    return {
      matched: true,
      sufficientWithoutLlm: true,
      reason: `Deterministic extractor resolved ${slotCount} slot(s).`,
      data: {
        intentSupported: true,
        intentCategory: isCorrection ? 'CORRECT_FACT' : 'START_OR_CONTINUE_JOURNEY',
        detectedLanguageCode: detectedLang,
        extractedSlots,
        englishSearchKeywords: keywords,
        ambiguityDetected: false,
        ambiguityReason: null,
      },
    };
  }

  return {
    matched: false,
    sufficientWithoutLlm: false,
    reason: 'No unambiguous deterministic slot or question pattern matched.',
    data: {
      intentSupported: true,
      intentCategory: 'AMBIGUOUS_NOISE',
      detectedLanguageCode: detectedLang,
      extractedSlots: {},
      englishSearchKeywords: keywords,
      ambiguityDetected: true,
      ambiguityReason: 'Could not unambiguously resolve details; clarification needed.',
    },
  };
}
