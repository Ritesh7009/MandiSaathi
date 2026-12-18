import { ENV } from '../config/env.ts';

export const GNANI_STT_URL = process.env.GNANI_STT_URL || 'https://api.vachana.ai/stt/v3';
export const GNANI_TTS_URL = process.env.GNANI_TTS_URL || 'https://api.vachana.ai/api/v1/tts/inference';

export const LANGUAGE_SUPPORT_MATRIX: Record<
  string,
  {
    name: string;
    bcp47: string;
    gnaniSttCode: string;
    gnaniTtsSpeaker: string;
    uiCoverage: 'COMPLETE' | 'CORE_LOCALIZED';
    speechSupport: 'CLOUD_STT_TTS' | 'CLOUD_STT_BROWSER_TTS';
  }
> = {
  hi: { name: 'Hindi', bcp47: 'hi-IN', gnaniSttCode: 'hi-IN', gnaniTtsSpeaker: process.env.GNANI_TTS_VOICE_HINDI || 'Nalini', uiCoverage: 'COMPLETE', speechSupport: 'CLOUD_STT_TTS' },
  pa: { name: 'Punjabi', bcp47: 'pa-IN', gnaniSttCode: 'pa-IN', gnaniTtsSpeaker: process.env.GNANI_TTS_VOICE_PUNJABI || 'Nalini', uiCoverage: 'COMPLETE', speechSupport: 'CLOUD_STT_TTS' },
  en: { name: 'English', bcp47: 'en-IN', gnaniSttCode: 'en-IN', gnaniTtsSpeaker: process.env.GNANI_TTS_VOICE_ENGLISH || 'Kaveri', uiCoverage: 'COMPLETE', speechSupport: 'CLOUD_STT_TTS' },
  mr: { name: 'Marathi', bcp47: 'mr-IN', gnaniSttCode: 'mr-IN', gnaniTtsSpeaker: process.env.GNANI_TTS_VOICE_HINDI || 'Nalini', uiCoverage: 'CORE_LOCALIZED', speechSupport: 'CLOUD_STT_TTS' },
  gu: { name: 'Gujarati', bcp47: 'gu-IN', gnaniSttCode: 'gu-IN', gnaniTtsSpeaker: process.env.GNANI_TTS_VOICE_HINDI || 'Nalini', uiCoverage: 'CORE_LOCALIZED', speechSupport: 'CLOUD_STT_TTS' },
  bn: { name: 'Bengali', bcp47: 'bn-IN', gnaniSttCode: 'bn-IN', gnaniTtsSpeaker: process.env.GNANI_TTS_VOICE_HINDI || 'Nalini', uiCoverage: 'CORE_LOCALIZED', speechSupport: 'CLOUD_STT_TTS' },
  te: { name: 'Telugu', bcp47: 'te-IN', gnaniSttCode: 'te-IN', gnaniTtsSpeaker: process.env.GNANI_TTS_VOICE_HINDI || 'Nalini', uiCoverage: 'CORE_LOCALIZED', speechSupport: 'CLOUD_STT_TTS' },
  ta: { name: 'Tamil', bcp47: 'ta-IN', gnaniSttCode: 'ta-IN', gnaniTtsSpeaker: process.env.GNANI_TTS_VOICE_HINDI || 'Nalini', uiCoverage: 'CORE_LOCALIZED', speechSupport: 'CLOUD_STT_TTS' },
  kn: { name: 'Kannada', bcp47: 'kn-IN', gnaniSttCode: 'kn-IN', gnaniTtsSpeaker: process.env.GNANI_TTS_VOICE_HINDI || 'Nalini', uiCoverage: 'CORE_LOCALIZED', speechSupport: 'CLOUD_STT_TTS' },
  ml: { name: 'Malayalam', bcp47: 'ml-IN', gnaniSttCode: 'ml-IN', gnaniTtsSpeaker: process.env.GNANI_TTS_VOICE_HINDI || 'Nalini', uiCoverage: 'CORE_LOCALIZED', speechSupport: 'CLOUD_STT_TTS' },
};

export function isGnaniConfigured(): boolean {
  if (!ENV.GNANI_API_KEY) return false;
  if (process.env.GNANI_ENABLED?.trim().toLowerCase() === 'off') return false;
  return true;
}

export function resolveGnaniLangCode(lang?: string): string {
  const short = (lang || 'hi').trim().toLowerCase().slice(0, 2);
  return LANGUAGE_SUPPORT_MATRIX[short]?.bcp47 || 'hi-IN';
}

function parseRetryAfterMs(headerVal: string | null, defaultMs = 1500): number {
  if (!headerVal) return defaultMs;
  const secs = Number(headerVal.trim());
  if (Number.isFinite(secs) && secs > 0) {
    return Math.min(4000, Math.max(500, secs * 1000));
  }
  return defaultMs;
}

export async function transcribeWithGnani(
  audioBuffer: Buffer,
  filename: string,
  mimeType: string,
  language?: string,
  abortSignal?: AbortSignal,
): Promise<{
  ok: boolean;
  transcript: string;
  providerConfidence: number | null;
  detectedLanguage: string;
  sttLatencyMs: number;
  statusCode: number;
  errorCode?: string;
  errorMessage?: string;
}> {
  const apiKey = ENV.GNANI_API_KEY;
  const started = Date.now();
  const short = (language || 'hi').trim().toLowerCase().slice(0, 2);
  const meta = LANGUAGE_SUPPORT_MATRIX[short] || LANGUAGE_SUPPORT_MATRIX.hi!;

  if (!apiKey) {
    return {
      ok: false,
      transcript: '',
      providerConfidence: null,
      detectedLanguage: meta.bcp47,
      sttLatencyMs: Date.now() - started,
      statusCode: 503,
      errorCode: 'SPEECH_SERVICE_UNAVAILABLE',
      errorMessage: 'Speech transcription service is not configured on the server.',
    };
  }

  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let timedOut = false;
    try {
      const form = new FormData();
      const audioBlob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType || 'audio/wav' });
      form.append('audio_file', audioBlob, filename || 'recording.wav');
      form.append('language_code', meta.bcp47);
      form.append('format', 'transcribe');
      form.append('model', process.env.GNANI_STT_MODEL || 'prisma-v2.5');

      const controller = new AbortController();
      const timeoutMs = Number(process.env.GNANI_TIMEOUT_MS || 15000);
      const timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);
      if (abortSignal) {
        if (abortSignal.aborted) {
          clearTimeout(timeout);
          return {
            ok: false,
            transcript: '',
            providerConfidence: null,
            detectedLanguage: meta.bcp47,
            sttLatencyMs: Date.now() - started,
            statusCode: 499,
            errorCode: 'CLIENT_ABORTED',
            errorMessage: 'Voice request was cancelled by the client.',
          };
        }
        abortSignal.addEventListener('abort', () => controller.abort(), { once: true });
      }

      const response = await fetch(GNANI_STT_URL, {
        method: 'POST',
        headers: {
          'X-API-Key-ID': apiKey,
        },
        body: form,
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));

      const latency = Date.now() - started;

      if (response.status === 429 && attempt < maxAttempts) {
        const delayMs = parseRetryAfterMs(response.headers.get('retry-after'));
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }

      const rawText = await response.text();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsed = { rawText };
      }

      if (!response.ok) {
        const detailObj = parsed.detail as Record<string, unknown> | undefined;
        const errObj = parsed.error as Record<string, unknown> | undefined;
        const upstreamMsg =
          typeof errObj?.message === 'string'
            ? errObj.message
            : typeof detailObj?.message === 'string'
            ? detailObj.message
            : typeof parsed.message === 'string'
            ? parsed.message
            : typeof parsed.detail === 'string'
            ? parsed.detail
            : `Speech service returned HTTP ${response.status}`;

        return {
          ok: false,
          transcript: '',
          providerConfidence: null,
          detectedLanguage: meta.bcp47,
          sttLatencyMs: latency,
          statusCode: response.status,
          errorCode: response.status === 429 ? 'RATE_LIMITED' : 'STT_UPSTREAM_ERROR',
          errorMessage: upstreamMsg,
        };
      }

      const dataObj = parsed.data as Record<string, unknown> | undefined;
      const outputObj = parsed.output as Record<string, unknown> | undefined;
      const transcript = String(
        parsed.transcript || outputObj?.literal || parsed.text || dataObj?.transcript || '',
      ).trim();

      const rawConf = parsed.confidence ?? dataObj?.confidence ?? parsed.score;
      const providerConfidence =
        typeof rawConf === 'number' && Number.isFinite(rawConf) ? rawConf : null;
      const detectedLanguage =
        typeof parsed.detected_language_code === 'string' && parsed.detected_language_code.trim()
          ? parsed.detected_language_code.trim()
          : meta.bcp47;

      if (!transcript) {
        return {
          ok: false,
          transcript: '',
          providerConfidence,
          detectedLanguage,
          sttLatencyMs: latency,
          statusCode: 422,
          errorCode: 'NO_SPEECH_DETECTED',
          errorMessage: 'No clear speech was detected in your audio recording.',
        };
      }

      return {
        ok: true,
        transcript,
        providerConfidence,
        detectedLanguage,
        sttLatencyMs: latency,
        statusCode: 200,
      };
    } catch (err) {
      const wasClientAbort = Boolean(abortSignal?.aborted) && !timedOut;
      return {
        ok: false,
        transcript: '',
        providerConfidence: null,
        detectedLanguage: meta.bcp47,
        sttLatencyMs: Date.now() - started,
        statusCode: wasClientAbort ? 499 : 504,
        errorCode: wasClientAbort ? 'CLIENT_ABORTED' : 'STT_TIMEOUT',
        errorMessage: wasClientAbort
          ? 'Voice request was cancelled.'
          : timedOut
          ? 'Speech recognition request timed out.'
          : err instanceof Error
          ? err.message
          : 'Speech recognition request failed.',
      };
    }
  }

  return {
    ok: false,
    transcript: '',
    providerConfidence: null,
    detectedLanguage: meta.bcp47,
    sttLatencyMs: Date.now() - started,
    statusCode: 429,
    errorCode: 'RATE_LIMITED',
    errorMessage: 'Speech service rate limit exceeded. Please wait a moment and try again.',
  };
}

export async function synthesizeWithGnani(
  text: string,
  language?: string,
): Promise<{ audioBase64: string | null; error?: string }> {
  const apiKey = ENV.GNANI_API_KEY;
  if (!apiKey || !text.trim()) {
    return { audioBase64: null, error: 'TTS not configured' };
  }

  const short = (language || 'hi').trim().toLowerCase().slice(0, 2);
  const meta = LANGUAGE_SUPPORT_MATRIX[short] || LANGUAGE_SUPPORT_MATRIX.hi!;

  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(GNANI_TTS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key-ID': apiKey,
        },
        body: JSON.stringify({
          text: text.slice(0, 1000),
          voice: meta.gnaniTtsSpeaker,
          model: process.env.GNANI_TTS_MODEL || 'timbre-v2.5',
          language: meta.bcp47,
          speed: 1.0,
          audio_config: {
            sample_rate: 22050,
            num_channels: 1,
            sample_width: 2,
            encoding: 'linear_pcm',
            container: 'wav',
          },
        }),
        signal: AbortSignal.timeout(Number(process.env.GNANI_TIMEOUT_MS || 12000)),
      });

      if (response.status === 429 && attempt < maxAttempts) {
        const delayMs = parseRetryAfterMs(response.headers.get('retry-after'));
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }

      if (!response.ok) {
        return { audioBase64: null, error: `HTTP ${response.status}` };
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const buf = Buffer.from(await response.arrayBuffer());
      const isRiffWav = buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF';

      if (
        isRiffWav ||
        contentType.includes('audio/') ||
        contentType.includes('application/octet-stream')
      ) {
        return buf.length > 0 ? { audioBase64: buf.toString('base64') } : { audioBase64: null, error: 'Empty TTS audio' };
      }

      const data = JSON.parse(buf.toString('utf8')) as Record<string, unknown>;
      const b64 = String(
        data.audio || data.audioBase64 || data.audio_content || (data.data as Record<string, unknown> | undefined)?.audio || '',
      ).trim();
      return b64 ? { audioBase64: b64 } : { audioBase64: null, error: 'Empty TTS audio' };
    } catch (err) {
      return { audioBase64: null, error: err instanceof Error ? err.message : 'TTS request error' };
    }
  }

  return { audioBase64: null, error: 'HTTP 429' };
}
