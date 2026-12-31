export type PieceStyle = 'classic' | 'neo' | 'royal' | 'minimal' | 'pixel';
export type BoardRadius = 'sharp' | 'rounded' | 'pill';
export type AnimSpeed = 'instant' | 'fast' | 'smooth';

export interface EleitoTheme {
  id: string;
  name: string;
  pageBg: string;
  cardBg: string;
  cardBorder: string;
  accent: string;
  text: string;
  mutedText: string;
  boardLight: string;
  boardDark: string;
  lastMove: string;
  premove: string;
  arrowRed: string;
  arrowBlue: string;
  arrowGreen: string;
  pieceStyle: PieceStyle;
  showCoords: boolean;
  showLegalGuides: boolean;
  boardRadius: BoardRadius;
  animSpeed: AnimSpeed;
}

const DEFAULT_EXTRAS = {
  arrowRed: '#ef4444',
  arrowBlue: '#3b82f6',
  arrowGreen: '#22c55e',
  showCoords: true,
  showLegalGuides: true,
  boardRadius: 'rounded' as BoardRadius,
  animSpeed: 'fast' as AnimSpeed,
};

export const PIECE_SKINS: ReadonlyArray<{ id: PieceStyle; name: string; tag: string }> = [
  { id: 'classic', name: 'Staunton', tag: 'Clássico' },
  { id: 'neo', name: 'Neo Bold', tag: 'Moderno' },
  { id: 'royal', name: 'Royal Ouro', tag: 'Clash' },
  { id: 'minimal', name: 'Minimal', tag: 'Clean' },
  { id: 'pixel', name: 'Pixel 8-bit', tag: 'Retrô' },
];

export const PRESET_THEMES: readonly EleitoTheme[] = [
  {
    id: 'tournament-green',
    name: 'Torneio Verde',
    pageBg: '#141513',
    cardBg: '#20221e',
    cardBorder: '#343830',
    accent: '#81b64c',
    text: '#f5f5f4',
    mutedText: '#a8a29e',
    boardLight: '#eeeed2',
    boardDark: '#769656',
    lastMove: '#f6f669',
    premove: '#ef4444',
    pieceStyle: 'neo',
    ...DEFAULT_EXTRAS,
  },
  {
    id: 'classic-wood',
    name: 'Madeira Clássica',
    pageBg: '#19130e',
    cardBg: '#281e17',
    cardBorder: '#443226',
    accent: '#e5a443',
    text: '#faf3e8',
    mutedText: '#bba894',
    boardLight: '#f0d9b5',
    boardDark: '#b58863',
    lastMove: '#f5d547',
    premove: '#e76f51',
    pieceStyle: 'classic',
    ...DEFAULT_EXTRAS,
  },
  {
    id: 'midnight-neon',
    name: 'Meia-Noite Neon',
    pageBg: '#090f1d',
    cardBg: '#111b31',
    cardBorder: '#243558',
    accent: '#38bdf8',
    text: '#f1f5f9',
    mutedText: '#94a3b8',
    boardLight: '#cbd5e1',
    boardDark: '#475569',
    lastMove: '#38bdf8',
    premove: '#f43f5e',
    pieceStyle: 'minimal',
    ...DEFAULT_EXTRAS,
  },
  {
    id: 'retro-clash',
    name: 'Arena Clash',
    pageBg: '#0f1630',
    cardBg: '#19244d',
    cardBorder: '#314483',
    accent: '#facc15',
    text: '#fefce8',
    mutedText: '#a5b4fc',
    boardLight: '#d9f99d',
    boardDark: '#4d7c0f',
    lastMove: '#fde047',
    premove: '#fb923c',
    pieceStyle: 'royal',
    ...DEFAULT_EXTRAS,
  },
  {
    id: 'obsidian-gold',
    name: 'Obsidiana Ouro',
    pageBg: '#0b0b0d',
    cardBg: '#16161a',
    cardBorder: '#2d2a24',
    accent: '#f59e0b',
    text: '#fafaf9',
    mutedText: '#a1a1aa',
    boardLight: '#e7e0d0',
    boardDark: '#524b42',
    lastMove: '#fbbf24',
    premove: '#ef4444',
    pieceStyle: 'royal',
    ...DEFAULT_EXTRAS,
  },
  {
    id: 'warm-coffee',
    name: 'Café Quente',
    pageBg: '#17110f',
    cardBg: '#251c19',
    cardBorder: '#3e2f29',
    accent: '#d97706',
    text: '#f8efe9',
    mutedText: '#b59f95',
    boardLight: '#e9d8c8',
    boardDark: '#8c6249',
    lastMove: '#fbbf24',
    premove: '#dc2626',
    pieceStyle: 'classic',
    ...DEFAULT_EXTRAS,
  },
  {
    id: 'minimal-ice',
    name: 'Gelo Minimal',
    pageBg: '#0d1526',
    cardBg: '#1a253b',
    cardBorder: '#30415e',
    accent: '#60a5fa',
    text: '#f8fafc',
    mutedText: '#94a3b8',
    boardLight: '#e2e8f0',
    boardDark: '#64748b',
    lastMove: '#93c5fd',
    premove: '#fb7185',
    pieceStyle: 'minimal',
    ...DEFAULT_EXTRAS,
  },
  {
    id: 'sakura-zen',
    name: 'Cerejeira Zen',
    pageBg: '#191019',
    cardBg: '#281928',
    cardBorder: '#442b44',
    accent: '#f472b6',
    text: '#fdf2f8',
    mutedText: '#c4a7c4',
    boardLight: '#fce7f3',
    boardDark: '#9d4edd',
    lastMove: '#f9a8d4',
    premove: '#fb7185',
    pieceStyle: 'pixel',
    ...DEFAULT_EXTRAS,
  },
];

const THEME_KEY = 'eleitochess_theme_v2';
const VALID_STYLES: PieceStyle[] = ['classic', 'neo', 'royal', 'minimal', 'pixel'];

export function loadSavedTheme(): EleitoTheme {
  try {
    const raw = localStorage.getItem(THEME_KEY) || localStorage.getItem('eleitochess_theme_v1');
    if (!raw) return PRESET_THEMES[0];
    const parsed = JSON.parse(raw) as Partial<EleitoTheme>;
    return {
      ...PRESET_THEMES[0],
      ...parsed,
      pieceStyle: VALID_STYLES.includes(parsed.pieceStyle as PieceStyle)
        ? (parsed.pieceStyle as PieceStyle)
        : 'neo',
    };
  } catch {
    return PRESET_THEMES[0];
  }
}

export function saveTheme(theme: EleitoTheme): void {
  localStorage.setItem(THEME_KEY, JSON.stringify(theme));
}

export function applyThemeToDom(theme: EleitoTheme): void {
  const root = document.documentElement.style;
  root.setProperty('--bg-page', theme.pageBg);
  root.setProperty('--bg-card', theme.cardBg);
  root.setProperty('--border-card', theme.cardBorder);
  root.setProperty('--accent', theme.accent);
  root.setProperty('--text-main', theme.text);
  root.setProperty('--text-muted', theme.mutedText);
  root.setProperty('--board-light', theme.boardLight);
  root.setProperty('--board-dark', theme.boardDark);
  root.setProperty('--board-last-move', theme.lastMove);
  root.setProperty('--board-premove', theme.premove);
  root.setProperty('--arrow-red', theme.arrowRed || '#ef4444');
  root.setProperty('--arrow-blue', theme.arrowBlue || '#3b82f6');
  root.setProperty('--arrow-green', theme.arrowGreen || '#22c55e');

  const radius =
    theme.boardRadius === 'sharp' ? '2px' : theme.boardRadius === 'pill' ? '20px' : '12px';
  root.setProperty('--board-radius', radius);

  const anim =
    theme.animSpeed === 'instant' ? '0ms' : theme.animSpeed === 'smooth' ? '150ms' : '85ms';
  root.setProperty('--piece-anim-ms', anim);
}
