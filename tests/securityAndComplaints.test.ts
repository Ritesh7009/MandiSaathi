import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../server/app.ts';

describe('Security Controls, Grievance Token Lifecycle & Voice Boundary', () => {
  it('sets mandatory HTTP security headers and blocks disallowed CORS origins', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['x-powered-by']).toBeUndefined();

    const blockedOptions = await request(app)
      .options('/api/v1/health')
      .set('Origin', 'https://malicious-phishing-site.example');
    expect(blockedOptions.status).toBe(403);

    const noAllowOrigin = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://malicious-phishing-site.example');
    expect(noAllowOrigin.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('supports full complaint registration, masked PII, SHA-256 token tracking, admin history, duplicate prevention, and self-deletion', async () => {
    const app = createApp();

    const createRes = await request(app).post('/api/v1/complaints').send({
      category: 'WEIGHMENT',
      description: 'Electronic scale under-weighed wheat trolley by 18 kg at auction platform 4.',
      state: 'Punjab',
      district: 'Ludhiana',
      mandiCode: 'KHANNA_PB',
      farmerName: 'Harpreet Singh',
      farmerPhone: '9876543210',
    });

    expect(createRes.status).toBe(201);
    const { referenceNumber, trackingToken, farmerPhone, legalDisclosure, history } = createRes.body;
    expect(referenceNumber).toMatch(/^MS-\d{4}-[A-F0-9]{12}$/);
    expect(typeof trackingToken).toBe('string');
    expect(trackingToken.length).toBeGreaterThanOrEqual(32);
    expect(farmerPhone).toBe('******3210'); // PII masked
    expect(legalDisclosure).toContain('NOT an official government grievance portal');
    expect(Array.isArray(history)).toBe(true);
    expect(history[0].newStatus).toBe('RECORDED');

    // Duplicate submission within 15 minutes returns 409 Conflict
    const dupRes = await request(app).post('/api/v1/complaints').send({
      category: 'WEIGHMENT',
      description: 'Electronic scale under-weighed wheat trolley by 18 kg at auction platform 4.',
      state: 'Punjab',
      district: 'Ludhiana',
      mandiCode: 'KHANNA_PB',
    });
    expect(dupRes.status).toBe(409);

    // Unauthenticated registry list & unauthenticated lookup fail closed
    const listNoAuth = await request(app).get('/api/v1/complaints');
    expect(listNoAuth.status).toBe(403);

    const lookupNoToken = await request(app).get(`/api/v1/complaints/${referenceNumber}`);
    expect(lookupNoToken.status).toBe(403);

    const lookupWrongToken = await request(app)
      .get(`/api/v1/complaints/${referenceNumber}`)
      .set('X-Tracking-Token', 'invalid-wrong-token-12345');
    expect(lookupWrongToken.status).toBe(404);

    // Valid farmer header credential grants access & still returns no raw trackingToken
    const lookupValid = await request(app)
      .get(`/api/v1/complaints/${referenceNumber}`)
      .set('X-Tracking-Token', trackingToken);
    expect(lookupValid.status).toBe(200);
    expect(lookupValid.body.trackingToken).toBeUndefined();
    expect(lookupValid.body.farmerPhone).toBe('******3210');

    // Admin status update appends to ComplaintStatusHistory
    const patchRes = await request(app)
      .patch(`/api/v1/complaints/${referenceNumber}/status`)
      .set('X-Admin-Key', 'test-admin-secret-key')
      .send({ status: 'UNDER_REVIEW', note: 'Assigned to internal grievance review queue.' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.status).toBe('UNDER_REVIEW');
    expect(patchRes.body.history.length).toBe(2);

    // Farmer self-service erasure deletes the record
    const delRes = await request(app)
      .delete(`/api/v1/complaints/${referenceNumber}`)
      .set('X-Tracking-Token', trackingToken);
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);

    const postDeleteLookup = await request(app)
      .get(`/api/v1/complaints/${referenceNumber}`)
      .set('X-Tracking-Token', trackingToken);
    expect(postDeleteLookup.status).toBe(404);
  });

  it('rejects missing audio or unconfigured speech recognition without simulating sample transcripts', async () => {
    const prevKey = process.env.GNANI_API_KEY;
    delete process.env.GNANI_API_KEY;

    const app = createApp();
    const res = await request(app).post('/api/v1/voice/audio').field('language', 'hi-IN');
    expect(res.status).toBe(503);
    expect(res.body.errorCode).toBe('SPEECH_SERVICE_UNAVAILABLE');
    expect(res.body.transcript).toBe('');

    process.env.GNANI_API_KEY = 'dummy-test-key';
    const emptyAudioRes = await request(app).post('/api/v1/voice/audio').field('language', 'hi-IN');
    expect(emptyAudioRes.status).toBe(400);
    expect(emptyAudioRes.body.errorCode).toBe('EMPTY_AUDIO');
    expect(emptyAudioRes.body.transcript).toBe('');

    if (prevKey !== undefined) process.env.GNANI_API_KEY = prevKey;
    else delete process.env.GNANI_API_KEY;
  });

  it('exposes honest language support matrix covering all 10 Indian languages', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/languages/support');
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['bn', 'en', 'gu', 'hi', 'kn', 'ml', 'mr', 'pa', 'ta', 'te']);
    expect(res.body.hi.uiCoverage).toBe('COMPLETE');
    expect(res.body.mr.uiCoverage).toBe('CORE_LOCALIZED');
  });

  it('dispatches Gnani STT and TTS with X-API-Key-ID, language_code, and does not prematurely abort multipart uploads', async () => {
    const prevKey = process.env.GNANI_API_KEY;
    const origFetch = globalThis.fetch;
    process.env.GNANI_API_KEY = 'test-gnani-key-12345';

    const recordedCalls: Array<{ url: string; headers: Record<string, string>; bodyType: string; parsedBody?: unknown; formFields?: Record<string, string> }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = new Headers(init?.headers);
      const headerObj: Record<string, string> = {};
      headers.forEach((v, k) => {
        headerObj[k.toLowerCase()] = v;
      });

      if (url.includes('/stt/')) {
        const fd = init?.body as FormData;
        const formFields: Record<string, string> = {};
        if (fd && typeof fd.forEach === 'function') {
          fd.forEach((v, k) => {
            if (typeof v === 'string') formFields[k] = v;
          });
        }
        recordedCalls.push({ url, headers: headerObj, bodyType: 'formData', formFields });
        return new Response(
          JSON.stringify({ transcript: 'खन्ना मंडी में गेहूं का भाव', confidence: 0.94, detected_language_code: 'hi-IN' }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }

      const parsedBody = init?.body ? JSON.parse(String(init.body)) : undefined;
      recordedCalls.push({ url, headers: headerObj, bodyType: 'json', parsedBody });
      const wavHeader = Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt ', 'ascii');
      return new Response(wavHeader, { status: 200, headers: { 'content-type': 'audio/wav' } });
    }) as typeof fetch;

    try {
      const app = createApp();
      const wavBuf = Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt ', 'ascii');
      const res = await request(app)
        .post('/api/v1/voice/audio')
        .field('language', 'hi-IN')
        .attach('audio', wavBuf, { filename: 'recording.wav', contentType: 'audio/wav' });

      expect(res.status).toBe(200);
      expect(res.body.transcript).toBe('खन्ना मंडी में गेहूं का भाव');
      expect(res.body.isLiveGnaniConnected).toBe(true);
      expect(res.body.audioBase64).toBeTruthy();

      const sttCall = recordedCalls.find((c) => c.url.includes('/stt/'));
      expect(sttCall?.headers['x-api-key-id']).toBe('test-gnani-key-12345');
      expect(sttCall?.formFields?.language_code).toBe('hi-IN');
      expect(sttCall?.formFields?.format).toBe('transcribe');
      expect(sttCall?.formFields?.model).toBeTruthy();

      const ttsCall = recordedCalls.find((c) => c.url.includes('/tts/'));
      expect(ttsCall?.headers['x-api-key-id']).toBe('test-gnani-key-12345');
      expect((ttsCall?.parsedBody as Record<string, unknown>)?.voice).toBe('Nalini');
      expect((ttsCall?.parsedBody as Record<string, unknown>)?.language).toBe('hi-IN');
      expect((ttsCall?.parsedBody as Record<string, unknown>)?.text).toBeTruthy();
    } finally {
      globalThis.fetch = origFetch;
      if (prevKey !== undefined) process.env.GNANI_API_KEY = prevKey;
      else delete process.env.GNANI_API_KEY;
    }
  });
});
