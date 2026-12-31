export type PieceStyle = 'classic' | 'minimal';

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
  pieceStyle: PieceStyle;
}

export const PRESET_THEMES: readonly EleitoTheme[] = [
  {
    id: 'tournament-green',
    name: 'Torneio Verde',
    pageBg: '#161512',
    cardBg: '#23211d',
    cardBorder: '#38342e',
    accent: '#81b64c',
    text: '#f5f5f4',
    mutedText: '#a8a29e',
    boardLight: '#eeeed2',
    boardDark: '#769656',
    lastMove: '#f6f669',
    premove: '#ef4444',
    pieceStyle: 'classic',
  },
  {
    id: 'classic-wood',
    name: 'Madeira Clássica',
    pageBg: '#1b140f',
    cardBg: '#2a1f18',
    cardBorder: '#443227',
    accent: '#e09f3e',
    text: '#faf3e8',
    mutedText: '#bba894',
    boardLight: '#f0d9b5',
    boardDark: '#b58863',
    lastMove: '#f5d547',
    premove: '#e76f51',
    pieceStyle: 'classic',
  },
  {
    id: 'midnight-neon',
    name: 'Meia-Noite Neon',
    pageBg: '#0b1120',
    cardBg: '#131d35',
    cardBorder: '#263759',
    accent: '#38bdf8',
    text: '#f1f5f9',
    mutedText: '#94a3b8',
    boardLight: '#cbd5e1',
    boardDark: '#475569',
    lastMove: '#38bdf8',
    premove: '#f43f5e',
    pieceStyle: 'minimal',
  },
  {
    id: 'warm-coffee',
    name: 'Café Quente',
    pageBg: '#181210',
    cardBg: '#261d1a',
    cardBorder: '#3f302b',
    accent: '#d97706',
    text: '#f8efe9',
    mutedText: '#b59f95',
    boardLight: '#e9d8c8',
    boardDark: '#8c6249',
    lastMove: '#fbbf24',
    premove: '#dc2626',
    pieceStyle: 'classic',
  },
  {
    id: 'minimal-ice',
    name: 'Gelo Minimal',
    pageBg: '#0f172a',
    cardBg: '#1e293b',
    cardBorder: '#334155',
    accent: '#60a5fa',
    text: '#f8fafc',
    mutedText: '#94a3b8',
    boardLight: '#e2e8f0',
    boardDark: '#64748b',
    lastMove: '#93c5fd',
    premove: '#fb7185',
    pieceStyle: 'minimal',
  },
  {
    id: 'retro-clash',
    name: 'Retrô Clash',
    pageBg: '#111834',
    cardBg: '#1b2650',
    cardBorder: '#344785',
    accent: '#facc15',
    text: '#fefce8',
    mutedText: '#a5b4fc',
    boardLight: '#d9f99d',
    boardDark: '#4d7c0f',
    lastMove: '#fde047',
    premove: '#fb923c',
    pieceStyle: 'classic',
  },
];

const THEME_KEY = 'eleitochess_theme_v1';

export function loadSavedTheme(): EleitoTheme {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (!raw) return PRESET_THEMES[0];
    const parsed = JSON.parse(raw) as Partial<EleitoTheme>;
    return {
      ...PRESET_THEMES[0],
      ...parsed,
      pieceStyle: parsed.pieceStyle === 'minimal' ? 'minimal' : 'classic',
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
}
