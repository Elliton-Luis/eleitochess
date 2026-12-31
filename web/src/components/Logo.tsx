import React from 'react';

interface LogoProps {
  size?: number;
  showText?: boolean;
  subtitle?: string;
}

export const EleitoLogo: React.FC<LogoProps> = ({
  size = 40,
  showText = true,
  subtitle,
}) => {
  return (
    <div className="brand-mark">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="brand-logo-svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ec-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--accent)" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
          <linearGradient id="ec-crown" x1="16" y1="10" x2="48" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#e2e8f0" />
          </linearGradient>
        </defs>
        {/* Shield / Board badge */}
        <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#ec-bg)" />
        {/* Subtle 2x2 chess checkerboard glint */}
        <rect x="8" y="8" width="24" height="24" rx="6" fill="#ffffff" fillOpacity="0.1" />
        <rect x="32" y="32" width="24" height="24" rx="6" fill="#ffffff" fillOpacity="0.1" />
        {/* Royal Crown atop Knight */}
        <path
          d="M23 16 L26.5 11 L31 15 L35.5 11 L39 16 Z"
          fill="#facc15"
          stroke="#0f172a"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Crisp Knight Silhouette */}
        <path
          d="M20 49 H45 L43 42 C46.5 36.5 46.5 27.5 41.5 21.5 C38 17.5 32.5 16.5 28 18 L24 16.5 L23 21.5 C19.5 24 17 28 17 31.5 C17 34.5 19.5 36.2 22.5 35.5 L26.5 33.8 C27.5 36.5 23.5 39.5 21 43 Z"
          fill="url(#ec-crown)"
          stroke="#0f172a"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Knight Eye */}
        <circle cx="25.5" cy="25.5" r="2" fill="#0f172a" />
        {/* Base Bar */}
        <rect
          x="17"
          y="48"
          width="30"
          height="5.5"
          rx="2.75"
          fill="#facc15"
          stroke="#0f172a"
          strokeWidth="2"
        />
      </svg>

      {showText && (
        <div className="brand-text">
          <strong className="brand-wordmark">
            Eleito<span>Chess</span>
          </strong>
          {subtitle && <small>{subtitle}</small>}
        </div>
      )}
    </div>
  );
};
