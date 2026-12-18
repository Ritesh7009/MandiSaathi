import React from 'react';
import { ArrowUpRight } from '@phosphor-icons/react';

interface PromptChipProps {
  text: string;
  onClick: (text: string) => void;
  langTag?: string;
}

export const PromptChip: React.FC<PromptChipProps> = ({ text, onClick }) => {
  return (
    <button
      type="button"
      onClick={() => onClick(text)}
      className="group w-full sm:w-auto max-w-full inline-flex items-center gap-2 text-left px-3.5 py-2.5 min-h-[44px] text-sm rounded-lg bg-surface border border-line hover:border-canopy/40 hover:bg-canopy-soft transition-colors text-ink cursor-pointer"
    >
      <ArrowUpRight
        weight="bold"
        className="w-4 h-4 text-saffron-ink dark:text-saffron group-hover:text-canopy dark:group-hover:text-canopy-bright shrink-0"
      />
      <span className="font-medium flex-1 min-w-0 truncate sm:flex-initial sm:max-w-md">{text}</span>
    </button>
  );
};
