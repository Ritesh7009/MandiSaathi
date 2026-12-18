import React, { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';

interface VoiceWaveVisualizerProps {
  isRecording: boolean;
  isProcessing: boolean;
  audioLevel?: number;
}

const SPECTRUM_WEIGHTS = [
  0.32, 0.48, 0.64, 0.78, 0.92, 0.84, 0.68, 0.88,
  0.98, 0.78, 0.65, 0.88, 0.74, 0.56, 0.72, 0.54,
];

/**
 * Calm voice activity indicator in farmer-friendly language without technical telemetry jargon.
 */
export const VoiceWaveVisualizer: React.FC<VoiceWaveVisualizerProps> = ({
  isRecording,
  isProcessing,
  audioLevel = 0.5,
}) => {
  const { t } = useLanguage();
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (!isProcessing || reduce) return;
    let rafId = 0;
    let start: number | null = null;

    const tick = (now: number) => {
      if (start === null) start = now;
      setPhase((now - start) * 0.006);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(rafId);
  }, [isProcessing, reduce]);

  if (!isRecording && !isProcessing) {
    return null;
  }

  const statusText = isRecording ? t('micListening') : t('micProcessing');

  return (
    <div
      role="status"
      aria-live="polite"
      className="my-4 w-full max-w-md mx-auto rounded-xl border border-line bg-surface-subtle p-4 select-none"
    >
      <div className="flex items-center justify-between text-sm mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              isRecording ? 'bg-red-600 animate-pulse' : 'bg-saffron animate-pulse'
            }`}
          />
          <span className="font-semibold text-ink truncate">{statusText}</span>
        </div>
      </div>

      <div className="flex items-end justify-center gap-1.5 h-14 px-3 py-2 rounded-lg bg-surface border border-line">
        {SPECTRUM_WEIGHTS.map((weight, i) => {
          const activeLevel = reduce
            ? 0.45 * weight + 0.15
            : isRecording
            ? Math.max(0.16, Math.min(1, weight * (audioLevel * 1.65 + 0.24)))
            : 0.36 + 0.34 * Math.sin(i * 0.55 + phase);

          const heightPercent = Math.round(activeLevel * 100);

          return (
            <div key={i} className="flex-1 flex flex-col justify-end items-center h-full max-w-[12px]">
              <div
                className={`w-full rounded-sm transition-[height] duration-75 motion-reduce:transition-none ${
                  isProcessing ? 'bg-saffron' : 'bg-canopy dark:bg-canopy-bright'
                }`}
                style={{
                  height: `${heightPercent}%`,
                  minHeight: '4px',
                  opacity: 0.5 + activeLevel * 0.5,
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
