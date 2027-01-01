import React from 'react';
import type { Color, PieceSymbol } from '@eleitochess/shared';
import type { PieceStyle } from '../lib/themes.ts';

interface PieceSvgProps {
  type: PieceSymbol;
  color: Color;
  style?: PieceStyle;
  className?: string;
}

const SPRITE_SETS = new Set<PieceStyle>([
  'staunty',
  'maestro',
  'fantasy',
  'governor',
  'california',
  'cburnett',
  'pixel',
]);

export const ChessPieceSvg: React.FC<PieceSvgProps> = React.memo(
  ({ type, color, style = 'staunty', className }) => {
    if (SPRITE_SETS.has(style)) {
      const code = `${color}${type.toUpperCase()}`;
      return (
        <img
          src={`/pieces/${style}/${code}.svg`}
          alt=""
          draggable={false}
          decoding="async"
          className={className}
          aria-hidden="true"
        />
      );
    }

    const isWhite = color === 'w';

    // DRAMATIC APPLE LIQUID GLASS TRANSLUCENT B&W PIECES (UNMISTAKABLE HIGH-CONTRAST SHADOW & RIM!)
    if (style === 'glass') {
      const gradId = `ec-glass-${color}-${type}`;
      const rimId = `ec-rim-${color}-${type}`;
      // White glass gets a crisp deep obsidian outer contour + heavy shadow so it NEVER disappears on white glass squares!
      // Black glass gets a sharp pure-white luminous specular contour so it pops dramatically on black glass squares!
      const stroke = isWhite ? '#09090b' : 'rgba(255,255,255,0.95)';
      const inner = isWhite ? '#18181b' : 'rgba(255,255,255,0.75)';
      return (
        <svg
          viewBox="0 0 45 45"
          className={`${className ?? ''} ${isWhite ? 'piece-glass-white' : 'piece-glass-black'}`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="12%" y1="4%" x2="88%" y2="96%">
              {isWhite ? (
                <>
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
                  <stop offset="48%" stopColor="#e4e4e7" stopOpacity="0.72" />
                  <stop offset="100%" stopColor="#a1a1aa" stopOpacity="0.88" />
                </>
              ) : (
                <>
                  <stop offset="0%" stopColor="#3f3f46" stopOpacity="0.88" />
                  <stop offset="45%" stopColor="#09090b" stopOpacity="0.78" />
                  <stop offset="100%" stopColor="#18181b" stopOpacity="0.94" />
                </>
              )}
            </linearGradient>
            <linearGradient id={rimId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity={isWhite ? '0.95' : '0.85'} />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.08" />
            </linearGradient>
          </defs>
          <g
            fill={`url(#${gradId})`}
            stroke={stroke}
            strokeWidth={isWhite ? '2.15' : '1.9'}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {type === 'p' && (
              <>
                <path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" />
                <ellipse cx="21" cy="12" rx="1.6" ry="1.1" fill={`url(#${rimId})`} stroke="none" />
              </>
            )}
            {type === 'r' && (
              <>
                <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
                <path d="M34 14l-3 3H14l-3-3M31 17v12.5H14V17M31 29.5l1.5 2.5h-20l1.5-2.5" />
                <path d="M14 19h17" fill="none" stroke={inner} strokeWidth="1" opacity="0.65" />
              </>
            )}
            {type === 'n' && (
              <>
                <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
                <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" />
                <circle cx="15" cy="15.8" r="1.2" fill={inner} stroke="none" />
              </>
            )}
            {type === 'b' && (
              <>
                <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
                <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
                <circle cx="22.5" cy="8" r="2.5" />
                <path d="M22.5 15v5M20 17.5h5" fill="none" stroke={inner} strokeWidth="1.4" />
              </>
            )}
            {type === 'q' && (
              <>
                <circle cx="6" cy="12" r="2.3" />
                <circle cx="14" cy="9" r="2.3" />
                <circle cx="22.5" cy="8" r="2.5" />
                <circle cx="31" cy="9" r="2.3" />
                <circle cx="39" cy="12" r="2.3" />
                <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" />
                <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
              </>
            )}
            {type === 'k' && (
              <>
                <path d="M22.5 11.63V6M20 8h5" fill="none" stroke={stroke} strokeWidth="2.1" />
                <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
                <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
                <path d="M12.5 30.5c5-2.6 15-2.6 20 0" fill="none" stroke={inner} strokeWidth="1.2" opacity="0.7" />
              </>
            )}
          </g>
        </svg>
      );
    }

    if (style === 'minimal') {
      const fill = isWhite ? '#ffffff' : '#1b1d21';
      const stroke = isWhite ? '#18181b' : '#09090b';
      const detail = isWhite ? '#18181b' : '#e4e4e7';
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g fill={fill} stroke={stroke} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            {type === 'p' && (
              <>
                <circle cx="22.5" cy="14" r="6" />
                <path d="M13 36 C13 26 17 22 22.5 22 C28 22 32 26 32 36 Z" />
                <rect x="11" y="35.5" width="23" height="4" rx="2" />
              </>
            )}
            {type === 'r' && (
              <>
                <path d="M12 10 h5 v4 h3.5 v-4 h4 v4 h3.5 v-4 h5 v8 l-3 3 v13 h-15 v-13 l-3-3 z" />
                <rect x="10" y="35" width="25" height="4.5" rx="2" />
              </>
            )}
            {type === 'n' && (
              <>
                <path d="M14 35 C14 25 18 22 18 18 L12 20 L11 16 L18 10 L21 7 L23 10 C29 11 33 17 33 25 L33 35 Z" />
                <circle cx="19" cy="14.5" r="1.4" fill={detail} stroke="none" />
                <rect x="11" y="35" width="23" height="4.5" rx="2" />
              </>
            )}
            {type === 'b' && (
              <>
                <circle cx="22.5" cy="8.5" r="2.8" />
                <path d="M14 35 C14 24 16 14 22.5 11.5 C29 14 31 24 31 35 Z" />
                <path d="M19 20 L26 20 M22.5 16.5 L22.5 23.5" stroke={detail} strokeWidth="1.9" />
                <rect x="11" y="35" width="23" height="4.5" rx="2" />
              </>
            )}
            {type === 'q' && (
              <>
                <path d="M9 14 L15 24 L22.5 11 L30 24 L36 14 L33 35 L12 35 Z" />
                <circle cx="9" cy="12" r="2.2" />
                <circle cx="22.5" cy="9" r="2.4" />
                <circle cx="36" cy="12" r="2.2" />
                <rect x="10" y="35" width="25" height="4.5" rx="2" />
              </>
            )}
            {type === 'k' && (
              <>
                <path d="M22.5 6 v8 M18.5 9.5 h8" stroke={stroke} strokeWidth="2.4" />
                <path d="M12 35 L11 19 C11 15 16 14 22.5 16 C29 14 34 15 34 19 L33 35 Z" />
                <rect x="10" y="35" width="25" height="4.5" rx="2" />
              </>
            )}
          </g>
        </svg>
      );
    }

    // Royal Ouro (Clash-inspired gold accents)
    const fill = isWhite ? '#fffbeb' : '#1e1b2e';
    const stroke = isWhite ? '#78350f' : '#f59e0b';
    const detail = '#f59e0b';

    return (
      <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
        <g fill={fill} stroke={stroke} strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
          {type === 'p' && (
            <>
              <path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" />
              <rect x="13" y="36" width="19" height="3" rx="1.5" fill="#facc15" stroke={stroke} strokeWidth="1.2" />
            </>
          )}
          {type === 'r' && (
            <>
              <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
              <path d="M34 14l-3 3H14l-3-3M31 17v12.5H14V17M31 29.5l1.5 2.5h-20l1.5-2.5" />
              <path d="M11 14h23M14 29.5h17M14 16.5h17" fill="none" stroke={detail} strokeWidth="1.3" />
            </>
          )}
          {type === 'n' && (
            <>
              <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
              <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" />
              <circle cx="9.5" cy="25.5" r="0.9" fill={detail} stroke="none" />
              <path d="M15 36.5h23" stroke="#facc15" strokeWidth="2.4" />
            </>
          )}
          {type === 'b' && (
            <>
              <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
              <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
              <circle cx="22.5" cy="8" r="2.6" fill="#facc15" />
              <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" fill="none" stroke={detail} strokeWidth="1.5" />
            </>
          )}
          {type === 'q' && (
            <>
              <circle cx="6" cy="12" r="2.5" fill="#facc15" />
              <circle cx="14" cy="9" r="2.5" fill="#facc15" />
              <circle cx="22.5" cy="8" r="2.6" fill="#facc15" />
              <circle cx="31" cy="9" r="2.5" fill="#facc15" />
              <circle cx="39" cy="12" r="2.5" fill="#facc15" />
              <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" />
              <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
              <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke={detail} strokeWidth="1.3" />
            </>
          )}
          {type === 'k' && (
            <>
              <path d="M22.5 11.63V6M20 8h5" fill="none" stroke="#facc15" strokeWidth="2.3" />
              <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
              <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
              <path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" fill="none" stroke={detail} strokeWidth="1.3" />
            </>
          )}
        </g>
      </svg>
    );
  }
);

ChessPieceSvg.displayName = 'ChessPieceSvg';
