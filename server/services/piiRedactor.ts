export interface RedactionSummary {
  redactedText: string;
  hadRedactions: boolean;
  redactions: Array<{ category: 'AADHAAR_PATTERN' | 'BANK_ACCOUNT_PATTERN' | 'IFSC_CODE' | 'PAN_CARD' | 'PHONE_NUMBER'; count: number }>;
}

const RULES: Array<{
  category: RedactionSummary['redactions'][number]['category'];
  regex: RegExp;
  replacement: string;
}> = [
  {
    category: 'AADHAAR_PATTERN',
    regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g,
    replacement: '[REDACTED_ID_12DIGIT]',
  },
  {
    category: 'BANK_ACCOUNT_PATTERN',
    regex: /\b\d{9,18}\b/g,
    replacement: '[REDACTED_LONG_NUMBER]',
  },
  {
    category: 'IFSC_CODE',
    regex: /\b[A-Z]{4}0[A-Z0-9]{6}\b/gi,
    replacement: '[REDACTED_IFSC]',
  },
  {
    category: 'PAN_CARD',
    regex: /\b[A-Z]{5}\d{4}[A-Z]\b/gi,
    replacement: '[REDACTED_PAN]',
  },
  {
    category: 'PHONE_NUMBER',
    regex: /(?:\+91[\s-]?)?\b[6-9]\d{9}\b/g,
    replacement: '[REDACTED_PHONE]',
  },
];

/**
 * Redacts sensitive personal/financial digits BEFORE sending transcripts to external LLM APIs
 * or storing conversation logs.
 */
export function redactSensitiveCitizenText(rawText: string): RedactionSummary {
  let working = String(rawText || '');
  const redactions: RedactionSummary['redactions'] = [];

  for (const rule of RULES) {
    const matches = working.match(rule.regex);
    if (matches && matches.length > 0) {
      redactions.push({ category: rule.category, count: matches.length });
      working = working.replace(rule.regex, rule.replacement);
    }
  }

  return {
    redactedText: working.trim(),
    hadRedactions: redactions.length > 0,
    redactions,
  };
}
