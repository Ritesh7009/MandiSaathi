import React from 'react';

export const BrandLogo: React.FC<{ size?: number; className?: string }> = ({
  size = 32,
  className = '',
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 512 512"
    width={size}
    height={size}
    aria-hidden="true"
    className={className}
  >
    <defs>
      <linearGradient id="ms-logo-bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#1E5C42" />
        <stop offset="100%" stopColor="#113928" />
      </linearGradient>
      <linearGradient id="ms-logo-gold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#F2D179" />
        <stop offset="100%" stopColor="#C29B44" />
      </linearGradient>
    </defs>
    <rect width="512" height="512" rx="112" fill="url(#ms-logo-bg)" />
    <circle cx="256" cy="256" r="200" fill="none" stroke="#D7B66A" strokeWidth="6" opacity="0.4" />
    <g transform="translate(256, 256)">
      <path d="M 0,160 Q -5,40 0,-140" fill="none" stroke="url(#ms-logo-gold)" strokeWidth="12" strokeLinecap="round" />
      <path d="M 0,-140 C 14,-170 0,-200 0,-200 C 0,-200 -14,-170 0,-140 Z" fill="url(#ms-logo-gold)" />
      <path d="M 4,-110 C 35,-125 50,-95 4,-85 Z" fill="url(#ms-logo-gold)" />
      <path d="M 4,-70 C 45,-85 60,-55 4,-45 Z" fill="url(#ms-logo-gold)" />
      <path d="M 4,-30 C 50,-45 65,-15 4,-5 Z" fill="url(#ms-logo-gold)" />
      <path d="M 4,10 C 50,-5 65,25 4,35 Z" fill="url(#ms-logo-gold)" />
      <path d="M -4,-110 C -35,-125 -50,-95 -4,-85 Z" fill="url(#ms-logo-gold)" />
      <path d="M -4,-70 C -45,-85 -60,-55 -4,-45 Z" fill="url(#ms-logo-gold)" />
      <path d="M -4,-30 C -50,-45 -65,-15 -4,-5 Z" fill="url(#ms-logo-gold)" />
      <path d="M -4,10 C -50,-5 -65,25 -4,35 Z" fill="url(#ms-logo-gold)" />
      <path d="M -4,65 C -70,55 -95,115 -10,125 Z" fill="#4ADE80" opacity="0.9" />
      <path d="M 4,65 C 70,55 95,115 10,125 Z" fill="#4ADE80" opacity="0.9" />
      <path d="M 85,-40 A 100 100 0 0 1 85,40" fill="none" stroke="#F5F3EA" strokeWidth="8" strokeLinecap="round" opacity="0.85" />
      <path d="M 115,-60 A 140 140 0 0 1 115,60" fill="none" stroke="#F5F3EA" strokeWidth="8" strokeLinecap="round" opacity="0.5" />
    </g>
  </svg>
);
