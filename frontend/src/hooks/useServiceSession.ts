import { useState, useEffect, useRef, useCallback } from 'react';
import { useLanguage, ALL_RECOGNIZED_LANGUAGES } from '../context/LanguageContext';
import { useNetwork } from '../context/NetworkContext';
import { ApiClientError } from '../services/apiClient';
import { serviceApi } from '../services/serviceApi';
import { convertTo16kHzWav } from '../utils/audioEncoder';
import {
  clearLocalServiceDraft,
  getStoredActiveSessionId,
  loadLocalServiceDraft,
  saveLocalServiceDraft,
  setStoredActiveSessionId,
  type LocalServiceDraft,
} from '../utils/serviceOfflineDrafts';
import type {
  CaseFileDto,
  CitizenReferralDto,
  ServiceJourneySummary,
  ServiceSessionSnapshot,
  VoiceDraftDto,
} from '../types/service';

export type ServiceMicState = 'idle' | 'recording' | 'transcribing' | 'processing' | 'permission_denied';

export function useServiceSession(featureEnabled: boolean) {
  const { language } = useLanguage();
  const { isOnline } = useNetwork();

  const [journeys, setJourneys] = useState<ServiceJourneySummary[]>([]);
  const [allowDevDemoJourney, setAllowDevDemoJourney] = useState(false);
  const [selectedJourneyCode, setSelectedJourneyCode] = useState<string>('');
  const [session, setSession] = useState<ServiceSessionSnapshot | null>(null);
  const [caseFile, setCaseFile] = useState<CaseFileDto | null>(null);
  const [referral, setReferral] = useState<CitizenReferralDto | null>(null);

  const [isLoadingJourneys, setIsLoadingJourneys] = useState(false);
  const [isLoadingSession, setIsLoadingSession] = useState(false);
  const [isSubmittingTurn, setIsSubmittingTurn] = useState(false);
  const [micState, setMicState] = useState<ServiceMicState>('idle');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [pendingVoiceDraft, setPendingVoiceDraft] = useState<VoiceDraftDto | null>(null);
  const [composerText, setComposerText] = useState('');
  const [lastAssistantReply, setLastAssistantReply] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastNotice, setLastNotice] = useState<string | null>(null);
  const [versionConflictNotice, setVersionConflictNotice] = useState<string | null>(null);
  const [localDraft, setLocalDraft] = useState<LocalServiceDraft | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingStartRef = useRef<number>(0);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);

  const bcp47Locale =
    ALL_RECOGNIZED_LANGUAGES.find((l) => l.code === language)?.bcp47 || 'hi-IN';

  const stopRecordingResources = useCallback(() => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopRecordingResources();
      if (audioElementRef.current) {
        audioElementRef.current.pause();
        audioElementRef.current = null;
      }
    };
  }, [stopRecordingResources]);

  const refreshLocalDraft = useCallback((sessionPublicId: string | undefined) => {
    if (!sessionPublicId) {
      setLocalDraft(null);
      return;
    }
    setLocalDraft(loadLocalServiceDraft(sessionPublicId));
  }, []);

  const loadJourneysAndResume = useCallback(async () => {
    if (!featureEnabled) return;
    setIsLoadingJourneys(true);
    setLastError(null);
    try {
      const data = await serviceApi.listJourneys();
      setJourneys(data.journeys);
      setAllowDevDemoJourney(data.allowDevDemoJourney);
      if (data.journeys.length > 0 && !selectedJourneyCode) {
        setSelectedJourneyCode(data.journeys[0]!.journeyCode);
      }

      const savedId = getStoredActiveSessionId();
      if (savedId) {
        setIsLoadingSession(true);
        try {
          const { snapshot } = await serviceApi.getSession(savedId);
          setSession(snapshot);
          setSelectedJourneyCode(snapshot.journeyCode);
          refreshLocalDraft(snapshot.sessionPublicId);
          if (snapshot.latestCaseFileRef) {
            try {
              const cf = await serviceApi.getCaseFile(snapshot.latestCaseFileRef);
              setCaseFile(cf.caseFile);
            } catch {
              // ignore case load error on resume
            }
          }
        } catch {
          setStoredActiveSessionId(null);
        } finally {
          setIsLoadingSession(false);
        }
      }
    } catch (err) {
      setLastError(err instanceof Error ? err.message : 'Unable to load available citizen journeys.');
    } finally {
      setIsLoadingJourneys(false);
    }
  }, [featureEnabled, refreshLocalDraft, selectedJourneyCode]);

  useEffect(() => {
    void loadJourneysAndResume();
  }, [featureEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const startNewSession = useCallback(
    async (journeyCodeOverride?: string) => {
      if (!featureEnabled) return;
      setIsLoadingSession(true);
      setLastError(null);
      setVersionConflictNotice(null);
      setCaseFile(null);
      setReferral(null);
      setPendingVoiceDraft(null);
      try {
        const { snapshot } = await serviceApi.createSession(
          journeyCodeOverride || selectedJourneyCode || undefined,
          language,
        );
        setSession(snapshot);
        setSelectedJourneyCode(snapshot.journeyCode);
        setStoredActiveSessionId(snapshot.sessionPublicId);
        refreshLocalDraft(snapshot.sessionPublicId);
        setLastNotice(
          language === 'hi'
            ? 'नया सेवा सहायता सत्र शुरू हो गया।'
            : language === 'pa'
            ? 'ਨਵਾਂ ਸੇਵਾ ਸਹਾਇਤਾ ਸੈਸ਼ਨ ਸ਼ੁਰੂ ਹੋ ਗਿਆ।'
            : 'Started a new citizen service navigation session.',
        );
      } catch (err) {
        setLastError(err instanceof Error ? err.message : 'Failed to start session.');
      } finally {
        setIsLoadingSession(false);
      }
    },
    [featureEnabled, language, refreshLocalDraft, selectedJourneyCode],
  );

  const resumeSessionById = useCallback(
    async (sessionPublicId: string) => {
      setIsLoadingSession(true);
      setLastError(null);
      setVersionConflictNotice(null);
      try {
        const { snapshot } = await serviceApi.getSession(sessionPublicId);
        setSession(snapshot);
        setSelectedJourneyCode(snapshot.journeyCode);
        setStoredActiveSessionId(snapshot.sessionPublicId);
        refreshLocalDraft(snapshot.sessionPublicId);
        if (snapshot.latestCaseFileRef) {
          const cf = await serviceApi.getCaseFile(snapshot.latestCaseFileRef);
          setCaseFile(cf.caseFile);
        } else {
          setCaseFile(null);
        }
      } catch (err) {
        setLastError(err instanceof Error ? err.message : 'Unable to resume session.');
      } finally {
        setIsLoadingSession(false);
      }
    },
    [refreshLocalDraft],
  );

  const handleVersionConflict = useCallback(
    async (err: unknown) => {
      if (err instanceof ApiClientError && err.status === 409 && session) {
        const embedded = (err.errorData as unknown as { snapshot?: ServiceSessionSnapshot } | undefined)
          ?.snapshot;
        if (embedded) {
          setSession(embedded);
        } else {
          try {
            const { snapshot } = await serviceApi.getSession(session.sessionPublicId);
            setSession(snapshot);
          } catch {
            // ignore reload error
          }
        }
        setVersionConflictNotice(
          language === 'hi'
            ? 'सत्र दूसरे टैब या अनुरोध से अपडेट हो गया था। नवीनतम स्थिति लोड कर दी गई है—कृपया पुनः जांच कर भेजें।'
            : language === 'pa'
            ? 'ਸੈਸ਼ਨ ਕਿਸੇ ਹੋਰ ਟੈਬ ਤੋਂ ਅੱਪਡੇਟ ਹੋ ਗਿਆ ਸੀ। ਤਾਜ਼ਾ ਸਥਿਤੀ ਲੋਡ ਕਰ ਦਿੱਤੀ ਗਈ ਹੈ।'
            : 'Session was updated elsewhere (version conflict). Loaded the latest server state—please review before submitting.',
        );
        return true;
      }
      return false;
    },
    [language, session],
  );

  const playBase64Audio = useCallback((base64: string | null) => {
    if (!base64) return;
    try {
      if (audioElementRef.current) {
        audioElementRef.current.pause();
      }
      const audio = new Audio(`data:audio/wav;base64,${base64}`);
      audioElementRef.current = audio;
      void audio.play().catch(() => {});
    } catch {
      // ignore playback failures
    }
  }, []);

  const startVoiceRecording = useCallback(async () => {
    if (!session) {
      setLastError(
        language === 'hi'
          ? 'कृपया पहले नीचे एक सेवा सत्र शुरू करें।'
          : language === 'pa'
          ? 'ਕਿਰਪਾ ਕਰਕੇ ਪਹਿਲਾਂ ਸੇਵਾ ਸੈਸ਼ਨ ਸ਼ੁਰੂ ਕਰੋ।'
          : 'Please start a service session first.',
      );
      return;
    }
    if (!isOnline) {
      setLastError(
        language === 'hi'
          ? 'आवाज़ से लिखने (Gnani STT) के लिए इंटरनेट आवश्यक है। ऑफ़लाइन रहते हुए आप नीचे ड्राफ़्ट सहेज सकते हैं।'
          : language === 'pa'
          ? 'ਆਵਾਜ਼ ਪਛਾਣ ਲਈ ਇੰਟਰਨੈੱਟ ਜ਼ਰੂਰੀ ਹੈ। ਆਫ਼ਲਾਈਨ ਤੁਸੀਂ ਡਰਾਫ਼ਟ ਸੰਭਾਲ ਸਕਦੇ ਹੋ।'
          : 'Live speech transcription requires an active internet connection. Save an offline draft below instead.',
      );
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicState('permission_denied');
      return;
    }

    setLastError(null);
    setPendingVoiceDraft(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      setMicState('recording');
      setRecordingSeconds(0);
      recordingStartRef.current = Date.now();

      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);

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
      recorder.ondataavailable = (ev) => {
        if (ev.data?.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const elapsed = Date.now() - recordingStartRef.current;
        stopRecordingResources();
        if (elapsed < 800) {
          setMicState('idle');
          setLastError(
            language === 'hi'
              ? 'रिकॉर्डिंग बहुत छोटी थी। कृपया कम से कम 1 सेकंड बोलें।'
              : language === 'pa'
              ? 'ਰਿਕਾਰਡਿੰਗ ਬਹੁਤ ਛੋਟੀ ਸੀ। ਘੱਟੋ-ਘੱਟ 1 ਸਕਿੰਟ ਬੋਲੋ।'
              : 'Recording was too short. Please speak for at least 1 second.',
          );
          return;
        }
        try {
          setMicState('transcribing');
          const rawBlob = new Blob(audioChunksRef.current, { type: effectiveMime });
          const processed = await convertTo16kHzWav(rawBlob);
          const draft = await serviceApi.uploadVoiceDraft(
            session.sessionPublicId,
            processed.blob,
            bcp47Locale,
          );
          setPendingVoiceDraft(draft);
          setMicState('idle');
        } catch (err) {
          setMicState('idle');
          setLastError(
            err instanceof Error ? err.message : 'Unable to transcribe audio via speech gateway.',
          );
        }
      };

      recorder.start(250);
    } catch (err) {
      stopRecordingResources();
      const name = (err as { name?: string })?.name;
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicState('permission_denied');
      } else {
        setMicState('idle');
        setLastError(err instanceof Error ? err.message : 'Microphone unavailable.');
      }
    }
  }, [bcp47Locale, isOnline, language, session, stopRecordingResources]);

  const stopVoiceRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else {
      stopRecordingResources();
      setMicState('idle');
    }
  }, [stopRecordingResources]);

  const discardVoiceDraft = useCallback(() => {
    setPendingVoiceDraft(null);
  }, []);

  const submitConfirmedText = useCallback(
    async (text: string, options?: { fromVoiceDraft?: boolean; generateTts?: boolean }) => {
      if (!session) return false;
      const trimmed = text.trim();
      if (!trimmed) return false;
      setIsSubmittingTurn(true);
      setLastError(null);
      setVersionConflictNotice(null);
      try {
        const res = await serviceApi.sendConfirmedMessage(session.sessionPublicId, {
          text: trimmed,
          language,
          expectedVersion: session.version,
          confirmedByUser: true,
          providerConfidence: options?.fromVoiceDraft ? pendingVoiceDraft?.providerConfidence ?? null : null,
          generateTts: options?.generateTts ?? Boolean(options?.fromVoiceDraft),
        });
        setSession(res.snapshot);
        setLastAssistantReply(res.assistantReply);
        if (options?.fromVoiceDraft) {
          setPendingVoiceDraft(null);
        } else {
          setComposerText('');
        }
        if (res.redactionWarning) {
          setLastNotice(res.redactionWarning);
        }
        if (res.audioBase64) {
          playBase64Audio(res.audioBase64);
        }
        return true;
      } catch (err) {
        const conflicted = await handleVersionConflict(err);
        if (!conflicted) {
          setLastError(err instanceof Error ? err.message : 'Failed to process message.');
        }
        return false;
      } finally {
        setIsSubmittingTurn(false);
      }
    },
    [handleVersionConflict, language, pendingVoiceDraft, playBase64Audio, session],
  );

  const patchFacts = useCallback(
    async (updates: Record<string, unknown>) => {
      if (!session) return false;
      setIsSubmittingTurn(true);
      setLastError(null);
      setVersionConflictNotice(null);
      try {
        const res = await serviceApi.patchFacts(
          session.sessionPublicId,
          updates,
          session.version,
        );
        setSession(res.snapshot);
        setCaseFile(null);
        setLastNotice(
          language === 'hi'
            ? 'विवरण अपडेट हो गया है और आवश्यकताओं की पुनः जांच की गई है।'
            : language === 'pa'
            ? 'ਵੇਰਵਾ ਅੱਪਡੇਟ ਹੋ ਗਿਆ ਹੈ ਅਤੇ ਲੋੜਾਂ ਦੀ ਮੁੜ ਜਾਂਚ ਕੀਤੀ ਗਈ ਹੈ।'
            : 'Details updated and readiness rules re-evaluated.',
        );
        return true;
      } catch (err) {
        const conflicted = await handleVersionConflict(err);
        if (!conflicted) {
          setLastError(err instanceof Error ? err.message : 'Failed to update facts.');
        }
        return false;
      } finally {
        setIsSubmittingTurn(false);
      }
    },
    [handleVersionConflict, language, session],
  );

  const confirmAndGenerateCaseFile = useCallback(async () => {
    if (!session) return null;
    setIsSubmittingTurn(true);
    setLastError(null);
    setVersionConflictNotice(null);
    try {
      const res = await serviceApi.confirmCaseFile(session.sessionPublicId, session.version);
      setSession(res.snapshot);
      setCaseFile(res.caseFile);
      return res.caseFile;
    } catch (err) {
      const conflicted = await handleVersionConflict(err);
      if (!conflicted) {
        setLastError(err instanceof Error ? err.message : 'Failed to generate case file.');
      }
      return null;
    } finally {
      setIsSubmittingTurn(false);
    }
  }, [handleVersionConflict, session]);

  const escalateSession = useCallback(
    async (reason: string, citizenNote: string) => {
      if (!session) return null;
      setIsSubmittingTurn(true);
      setLastError(null);
      try {
        const res = await serviceApi.escalateSession(
          session.sessionPublicId,
          reason,
          citizenNote,
          session.version,
        );
        setSession(res.snapshot);
        setReferral(res.referral);
        return res.referral;
      } catch (err) {
        const conflicted = await handleVersionConflict(err);
        if (!conflicted) {
          setLastError(err instanceof Error ? err.message : 'Failed to prepare referral summary.');
        }
        return null;
      } finally {
        setIsSubmittingTurn(false);
      }
    },
    [handleVersionConflict, session],
  );

  const revokeCurrentSession = useCallback(async () => {
    if (!session) return;
    setIsSubmittingTurn(true);
    try {
      await serviceApi.revokeSession(session.sessionPublicId);
      setStoredActiveSessionId(null);
      clearLocalServiceDraft(session.sessionPublicId);
      setSession(null);
      setCaseFile(null);
      setReferral(null);
      setPendingVoiceDraft(null);
      setLocalDraft(null);
      setLastNotice(
        language === 'hi'
          ? 'सत्र टोकन निष्क्रिय कर दिया गया है।'
          : language === 'pa'
          ? 'ਸੈਸ਼ਨ ਟੋਕਨ ਰੱਦ ਕਰ ਦਿੱਤਾ ਗਿਆ ਹੈ।'
          : 'Session access credential revoked.',
      );
    } catch (err) {
      setLastError(err instanceof Error ? err.message : 'Failed to revoke session.');
    } finally {
      setIsSubmittingTurn(false);
    }
  }, [language, session]);

  const deleteCurrentSession = useCallback(async () => {
    if (!session) return;
    setIsSubmittingTurn(true);
    try {
      await serviceApi.deleteSession(session.sessionPublicId);
      setStoredActiveSessionId(null);
      clearLocalServiceDraft(session.sessionPublicId);
      setSession(null);
      setCaseFile(null);
      setReferral(null);
      setPendingVoiceDraft(null);
      setLocalDraft(null);
      setLastNotice(
        language === 'hi'
          ? 'आपका सेवा सत्र और इतिहास स्थायी रूप से हटा दिया गया है।'
          : language === 'pa'
          ? 'ਤੁਹਾਡਾ ਸੇਵਾ ਸੈਸ਼ਨ ਅਤੇ ਇਤਿਹਾਸ ਪੱਕੇ ਤੌਰ ਤੇ ਮਿਟਾ ਦਿੱਤਾ ਗਿਆ ਹੈ।'
          : 'Your service session and history have been permanently deleted.',
      );
    } catch (err) {
      setLastError(err instanceof Error ? err.message : 'Failed to delete session.');
    } finally {
      setIsSubmittingTurn(false);
    }
  }, [language, session]);

  const saveOfflineDraft = useCallback(
    (noteText: string) => {
      if (!session) return;
      const draft: LocalServiceDraft = {
        sessionPublicId: session.sessionPublicId,
        baseSessionVersion: session.version,
        noteText,
        updatedAt: new Date().toISOString(),
      };
      saveLocalServiceDraft(draft);
      setLocalDraft(draft);
    },
    [session],
  );

  const discardOfflineDraft = useCallback(() => {
    if (!session) return;
    clearLocalServiceDraft(session.sessionPublicId);
    setLocalDraft(null);
  }, [session]);

  const applyOfflineDraftToComposer = useCallback(() => {
    if (!localDraft) return;
    setComposerText(localDraft.noteText);
  }, [localDraft]);

  const draftHasConflict = Boolean(
    localDraft && session && session.version > localDraft.baseSessionVersion,
  );

  return {
    journeys,
    allowDevDemoJourney,
    selectedJourneyCode,
    setSelectedJourneyCode,
    session,
    caseFile,
    referral,
    isLoadingJourneys,
    isLoadingSession,
    isSubmittingTurn,
    micState,
    recordingSeconds,
    pendingVoiceDraft,
    composerText,
    setComposerText,
    lastAssistantReply,
    lastError,
    setLastError,
    lastNotice,
    setLastNotice,
    versionConflictNotice,
    localDraft,
    draftHasConflict,
    isOnline,
    startNewSession,
    resumeSessionById,
    startVoiceRecording,
    stopVoiceRecording,
    discardVoiceDraft,
    submitConfirmedText,
    patchFacts,
    confirmAndGenerateCaseFile,
    escalateSession,
    revokeCurrentSession,
    deleteCurrentSession,
    saveOfflineDraft,
    discardOfflineDraft,
    applyOfflineDraftToComposer,
  };
}
