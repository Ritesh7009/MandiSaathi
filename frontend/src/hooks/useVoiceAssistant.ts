import { useState, useEffect, useRef, useCallback } from 'react';
import { api, ApiClientError } from '../services/apiClient';
import { convertTo16kHzWav } from '../utils/audioEncoder';
import { ALL_RECOGNIZED_LANGUAGES, useLanguage } from '../context/LanguageContext';
import { useNetwork } from '../context/NetworkContext';
import { VoiceQueryResponse, RecentConversation } from '../types';

export type AssistantState =
  | 'idle'
  | 'recording'
  | 'transcribing'
  | 'processing'
  | 'generating_audio'
  | 'answered'
  | 'error'
  | 'permission_denied';

export function useVoiceAssistant() {
  const { language } = useLanguage();
  const { isOnline } = useNetwork();

  const [state, setState] = useState<AssistantState>('idle');
  const [transcription, setTranscription] = useState<string>('');
  const [response, setResponse] = useState<VoiceQueryResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [micTestPassed, setMicTestPassed] = useState<boolean>(false);
  const [micTestError, setMicTestError] = useState<string | null>(null);
  const [isRequestInFlight, setIsRequestInFlight] = useState<boolean>(false);
  const [lastAudioDuration, setLastAudioDuration] = useState<number | null>(null);
  const [lastAudioSize, setLastAudioSize] = useState<number | null>(null);
  const [clientRoundtripMs, setClientRoundtripMs] = useState<number | null>(null);
  const [recentQueries, setRecentQueries] = useState<RecentConversation[]>([]);
  const [autoPlayAudio, setAutoPlayAudioState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mandisaathi_auto_audio') !== 'false';
    } catch {
      return true;
    }
  });

  const autoPlayAudioRef = useRef<boolean>(autoPlayAudio);
  useEffect(() => {
    autoPlayAudioRef.current = autoPlayAudio;
    try {
      localStorage.setItem('mandisaathi_auto_audio', autoPlayAudio ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  }, [autoPlayAudio]);

  const toggleAutoPlayAudio = useCallback(() => {
    setAutoPlayAudioState((prev) => !prev);
  }, []);

  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingStartTimeRef = useRef<number>(0);
  const maxRecordingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const activeAbortControllerRef = useRef<AbortController | null>(null);
  const requestLockRef = useRef<boolean>(false);

  const bcp47Locale =
    ALL_RECOGNIZED_LANGUAGES.find((l) => l.code === language)?.bcp47 || 'hi-IN';

  useEffect(() => {
    try {
      const stored = localStorage.getItem('mandisaathi_recent_conversations');
      if (stored) {
        setRecentQueries(JSON.parse(stored).slice(0, 4));
      }
    } catch {
      // ignore storage errors
    }
  }, [response]);

  const releaseMicrophoneResources = useCallback(() => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (maxRecordingTimeoutRef.current) {
      clearTimeout(maxRecordingTimeoutRef.current);
      maxRecordingTimeoutRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setAudioLevel(0);
  }, []);

  const saveConversation = useCallback((query: string, reply: string, lang: string) => {
    try {
      const conv: RecentConversation = {
        id: Date.now().toString(),
        query,
        response: reply,
        language: lang,
        timestamp: new Date().toISOString(),
      };
      const existing = localStorage.getItem('mandisaathi_recent_conversations');
      const list: RecentConversation[] = existing ? JSON.parse(existing) : [];
      list.unshift(conv);
      localStorage.setItem('mandisaathi_recent_conversations', JSON.stringify(list.slice(0, 10)));
      setRecentQueries(list.slice(0, 4));
    } catch {
      // ignore storage errors
    }
  }, []);

  const stopAudioPlayback = useCallback(() => {
    if (audioElementRef.current) {
      audioElementRef.current.pause();
      audioElementRef.current.currentTime = 0;
      audioElementRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlayingAudio(false);
  }, []);

  const fallbackWebSpeech = useCallback(
    (text: string) => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = bcp47Locale;
        utterance.rate = 0.95;
        utterance.onstart = () => setIsPlayingAudio(true);
        utterance.onend = () => setIsPlayingAudio(false);
        utterance.onerror = () => setIsPlayingAudio(false);
        window.speechSynthesis.speak(utterance);
      }
    },
    [bcp47Locale],
  );

  const playAudioResponse = useCallback(
    (res: VoiceQueryResponse) => {
      stopAudioPlayback();

      if (res.audioBase64) {
        try {
          const audio = new Audio(`data:audio/wav;base64,${res.audioBase64}`);
          audioElementRef.current = audio;
          audio.onplay = () => setIsPlayingAudio(true);
          audio.onended = () => setIsPlayingAudio(false);
          audio.onerror = () => {
            setIsPlayingAudio(false);
            fallbackWebSpeech(res.responseText);
          };
          audio.play().catch(() => fallbackWebSpeech(res.responseText));
        } catch {
          fallbackWebSpeech(res.responseText);
        }
      } else {
        fallbackWebSpeech(res.responseText);
      }
    },
    [stopAudioPlayback, fallbackWebSpeech],
  );

  const toggleAudioPlayback = useCallback(() => {
    if (isPlayingAudio) {
      stopAudioPlayback();
    } else if (response) {
      playAudioResponse(response);
    }
  }, [isPlayingAudio, response, stopAudioPlayback, playAudioResponse]);

  const stopAudioRecording = useCallback(() => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (maxRecordingTimeoutRef.current) {
      clearTimeout(maxRecordingTimeoutRef.current);
      maxRecordingTimeoutRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else {
      releaseMicrophoneResources();
    }
  }, [releaseMicrophoneResources]);

  const cancelActiveRequest = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    if (activeAbortControllerRef.current) {
      activeAbortControllerRef.current.abort();
      activeAbortControllerRef.current = null;
    }
    releaseMicrophoneResources();
    stopAudioPlayback();
    requestLockRef.current = false;
    setIsRequestInFlight(false);
    setState('idle');
    setErrorMessage(null);
  }, [releaseMicrophoneResources, stopAudioPlayback]);

  useEffect(() => {
    return () => {
      cancelActiveRequest();
    };
  }, [cancelActiveRequest]);

  const handleAudioProcessing = async (wavBlob: Blob) => {
    if (requestLockRef.current) return;
    requestLockRef.current = true;
    const uploadStart = Date.now();
    setIsRequestInFlight(true);
    setErrorMessage(null);

    const controller = new AbortController();
    activeAbortControllerRef.current = controller;

    try {
      setState('processing');
      const result = await api.sendVoiceAudio(wavBlob, bcp47Locale, controller.signal);
      setClientRoundtripMs(Date.now() - uploadStart);

      setTranscription(result.transcript || '');
      setResponse(result);

      if (result.statusCode && result.statusCode !== 200) {
        setState('error');
        setErrorMessage(result.engineNotice || result.responseText);
        return;
      }

      if (!result.transcript || result.transcript.trim() === '') {
        setState('error');
        setErrorMessage(
          language === 'hi'
            ? 'कोई स्पष्ट आवाज़ पहचानी नहीं जा सकी। कृपया माइक्रोफ़ोन के पास आकर दोबारा बोलें या टेक्स्ट बॉक्स का उपयोग करें।'
            : language === 'pa'
            ? 'ਕੋਈ ਸਾਫ਼ ਆਵਾਜ਼ ਸਮਝ ਨਹੀਂ ਆਈ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਬੋਲੋ ਜਾਂ ਹੇਠਾਂ ਲਿਖ ਕੇ ਪੁੱਛੋ।'
            : 'No clear speech was detected. Please speak closer to the microphone or use text input.',
        );
        return;
      }

      setState('answered');
      saveConversation(result.transcript, result.responseText, result.detectedLanguage);

      if (autoPlayAudioRef.current && result.audioBase64) {
        playAudioResponse(result);
      }
    } catch (err: unknown) {
      if (err instanceof ApiClientError && err.message.includes('cancelled')) {
        setState('idle');
        return;
      }
      setClientRoundtripMs(Date.now() - uploadStart);
      setState('error');

      if (err instanceof ApiClientError) {
        if (err.voiceResponse?.transcript) setTranscription(err.voiceResponse.transcript);
        if (err.voiceResponse) setResponse(err.voiceResponse);

        const s = err.status;
        if (s === 503) {
          setErrorMessage(
            err.voiceResponse?.responseText ||
              'Cloud speech recognition is currently unavailable. Please type your question in the text box below.',
          );
        } else if (s === 401 || s === 403) {
          setErrorMessage(`Speech gateway authentication failure (HTTP ${s}). Use text input instead.`);
        } else if (s === 429) {
          setErrorMessage('Voice rate limit reached (HTTP 429). Please retry in a few seconds.');
        } else if (s === 504 || s === 0) {
          setErrorMessage(`Voice gateway unavailable or timed out (HTTP ${s}). You can still type your question below.`);
        } else {
          setErrorMessage(err.message || `Voice request failed (HTTP ${s}).`);
        }
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to process voice query.');
      }
    } finally {
      activeAbortControllerRef.current = null;
      requestLockRef.current = false;
      setIsRequestInFlight(false);
    }
  };

  const startAudioRecording = async () => {
    if (requestLockRef.current || state === 'recording') return;

    if (!isOnline) {
      setState('error');
      setErrorMessage(
        language === 'hi'
          ? 'वॉइस पहचान (STT) के लिए इंटरनेट आवश्यक है। ऑफ़लाइन होने पर आप नीचे टेक्स्ट में या सहेजे गए मंडी भाव देख सकते हैं।'
          : language === 'pa'
          ? 'ਆਵਾਜ਼ ਪਛਾਣ (STT) ਲਈ ਇੰਟਰਨੈੱਟ ਜ਼ਰੂਰੀ ਹੈ। ਆਫ਼ਲਾਈਨ ਹੋਣ ਤੇ ਤੁਸੀਂ ਸੁਰੱਖਿਅਤ ਕੀਤੇ ਮੰਡੀ ਭਾਅ ਵੇਖ ਸਕਦੇ ਹੋ।'
          : 'Live cloud speech recognition requires an internet connection. Offline cached rates remain accessible on the Mandi Prices page.',
      );
      return;
    }

    setErrorMessage(null);
    setTranscription('');
    setResponse(null);
    stopAudioPlayback();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setState('permission_denied');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      setState('recording');
      setRecordingSeconds(0);
      recordingStartTimeRef.current = Date.now();

      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);

      if (maxRecordingTimeoutRef.current) clearTimeout(maxRecordingTimeoutRef.current);
      maxRecordingTimeoutRef.current = setTimeout(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          stopAudioRecording();
        }
      }, 15000);

      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const audioCtx = new AudioCtx();
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        const source = audioCtx.createMediaStreamSource(stream);
        source.connect(analyser);

        audioContextRef.current = audioCtx;
        analyserRef.current = analyser;

        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);

        const updateLevel = () => {
          if (analyserRef.current) {
            analyserRef.current.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < bufferLength; i++) {
              sum += dataArray[i] ?? 0;
            }
            setAudioLevel(sum / bufferLength / 255);
            animFrameRef.current = requestAnimationFrame(updateLevel);
          }
        };
        updateLevel();
      } catch {
        setAudioLevel(0.35);
      }

      const candidateMimes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/wav',
      ];
      const supportedMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? candidateMimes.find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);
      const effectiveMime = recorder.mimeType || supportedMime || 'audio/webm';
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data?.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const durationMs = Date.now() - recordingStartTimeRef.current;
        releaseMicrophoneResources();

        if (durationMs < 1000) {
          setState('error');
          setErrorMessage(
            language === 'hi'
              ? 'ऑडियो 1 सेकंड से छोटा है। कृपया कम से कम 1 सेकंड बोलें।'
              : language === 'pa'
              ? 'ਆਡੀਓ 1 ਸਕਿੰਟ ਤੋਂ ਛੋਟੀ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਘੱਟੋ-ਘੱਟ 1 ਸਕਿੰਟ ਬੋਲੋ।'
              : 'Audio clip too short (under 1 second). Speak clearly for at least 1 second.',
          );
          return;
        }

        try {
          setState('transcribing');
          const rawBlob = new Blob(audioChunksRef.current, { type: effectiveMime });
          const processed = await convertTo16kHzWav(rawBlob);
          setLastAudioDuration(processed.durationSeconds);
          setLastAudioSize(processed.byteSize);
          await handleAudioProcessing(processed.blob);
        } catch (convErr) {
          setState('error');
          setErrorMessage(
            'Audio conversion failed: ' + (convErr instanceof Error ? convErr.message : String(convErr)),
          );
        }
      };

      recorder.start(250);
    } catch (err: unknown) {
      releaseMicrophoneResources();
      const errorObj = err as { name?: string; message?: string };
      if (errorObj.name === 'NotAllowedError' || errorObj.name === 'PermissionDeniedError') {
        setState('permission_denied');
      } else {
        setState('error');
        setErrorMessage(errorObj.message || 'Microphone initialization failed.');
      }
    }
  };

  const executeTextQuery = useCallback(
    async (queryText: string) => {
      if (!queryText.trim() || requestLockRef.current) return;
      requestLockRef.current = true;
      setErrorMessage(null);
      setTranscription(queryText);
      setState('processing');
      setIsRequestInFlight(true);
      stopAudioPlayback();

      const controller = new AbortController();
      activeAbortControllerRef.current = controller;

      const queryStart = Date.now();
      try {
        const result = await api.sendVoiceQuery(queryText, language, controller.signal);
        setClientRoundtripMs(Date.now() - queryStart);
        setTranscription(result.transcript || queryText);
        setResponse(result);
        setState('answered');
        saveConversation(result.transcript || queryText, result.responseText, result.detectedLanguage);

        if (autoPlayAudioRef.current && result.audioBase64) {
          playAudioResponse(result);
        }
      } catch (err: unknown) {
        if (err instanceof ApiClientError && err.message.includes('cancelled')) {
          setState('idle');
          return;
        }
        setClientRoundtripMs(Date.now() - queryStart);
        setState('error');
        setErrorMessage(err instanceof Error ? err.message : 'Failed to process query.');
      } finally {
        activeAbortControllerRef.current = null;
        requestLockRef.current = false;
        setIsRequestInFlight(false);
      }
    },
    [language, stopAudioPlayback, saveConversation, playAudioResponse],
  );

  const testMicrophone = async () => {
    setMicTestError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setState('permission_denied');
      return;
    }
    let testStream: MediaStream | null = null;
    try {
      testStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const activeTracks = testStream.getAudioTracks();
      if (activeTracks.length === 0) {
        setMicTestError('No active audio input device detected.');
        return;
      }
      setMicTestPassed(true);
      setTimeout(() => setMicTestPassed(false), 3000);
    } catch {
      setState('permission_denied');
    } finally {
      if (testStream) {
        testStream.getTracks().forEach((track) => track.stop());
      }
    }
  };

  const clearRecentQueries = () => {
    localStorage.removeItem('mandisaathi_recent_conversations');
    setRecentQueries([]);
  };

  const clearError = () => {
    setErrorMessage(null);
    setState('idle');
  };

  return {
    state,
    setState,
    transcription,
    setTranscription,
    response,
    errorMessage,
    isPlayingAudio,
    autoPlayAudio,
    toggleAutoPlayAudio,
    audioLevel,
    recordingSeconds,
    micTestPassed,
    micTestError,
    isRequestInFlight,
    lastAudioDuration,
    lastAudioSize,
    clientRoundtripMs,
    recentQueries,
    startAudioRecording,
    stopAudioRecording,
    cancelActiveRequest,
    executeTextQuery,
    playAudioResponse,
    toggleAudioPlayback,
    testMicrophone,
    clearRecentQueries,
    clearError,
  };
}
