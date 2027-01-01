export type PieceStyle =
  | 'staunty'
  | 'maestro'
  | 'fantasy'
  | 'governor'
  | 'california'
  | 'cburnett'
  | 'glass'
  | 'pixel'
  | 'royal'
  | 'minimal';

export type BoardTexture = 'matte' | 'wood' | 'stone' | 'medieval' | 'glass';
export type BoardRadius = 'sharp' | 'rounded' | 'pill';
export type AnimSpeed = 'instant' | 'fast' | 'smooth';

export interface EleitoTheme {
  id: string;
  name: string;
  category: 'featured' | 'elaborate' | 'colorblind' | 'custom';
  badge?: string;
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
  boardTexture: BoardTexture;
  showCoords: boolean;
  showLegalGuides: boolean;
  boardRadius: BoardRadius;
  animSpeed: AnimSpeed;
}

const BASE_DEFAULTS = {
  arrowRed: '#ef4444',
  arrowBlue: '#3b82f6',
  arrowGreen: '#22c55e',
  showCoords: true,
  showLegalGuides: true,
  boardRadius: 'rounded' as BoardRadius,
  animSpeed: 'fast' as AnimSpeed,
};

export const PIECE_SKINS: ReadonlyArray<{ id: PieceStyle; name: string; tag: string }> = [
  { id: 'staunty', name: 'Staunty 3D', tag: '3D Profundo' },
  { id: 'maestro', name: 'Maestro 3D', tag: 'Esculpido' },
  { id: 'fantasy', name: 'Medieval', tag: 'Reino' },
  { id: 'governor', name: 'Madeira', tag: 'Clássico' },
  { id: 'california', name: 'Torneio Pro', tag: 'Limpo' },
  { id: 'cburnett', name: 'Oficial', tag: 'Padrão' },
  { id: 'glass', name: 'Vidro Apple', tag: 'Translúcido' },
  { id: 'royal', name: 'Royal Ouro', tag: 'Clash' },
  { id: 'pixel', name: 'Pixel 8-bit', tag: 'Retrô' },
  { id: 'minimal', name: 'Minimal', tag: 'Geométrico' },
];

export const PRESET_THEMES: readonly EleitoTheme[] = [
  // Featured (shown right away)
  {
    id: 'tournament-green',
    name: 'Torneio Verde',
    category: 'featured',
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
    pieceStyle: 'staunty',
    boardTexture: 'matte',
    ...BASE_DEFAULTS,
  },
  {
    id: 'apple-glass-bw',
    name: 'Apple Glass (P&B)',
    category: 'featured',
    badge: '🧊 Vidro Dramático',
    pageBg: '#040406',
    cardBg: '#111115',
    cardBorder: '#2e2e36',
    accent: '#f4f4f5',
    text: '#fafafa',
    mutedText: '#a1a1aa',
    boardLight: '#d4d4d8',
    boardDark: '#18181c',
    lastMove: '#ffffff',
    premove: '#a1a1aa',
    arrowRed: '#ffffff',
    arrowBlue: '#a1a1aa',
    arrowGreen: '#e4e4e7',
    pieceStyle: 'glass',
    boardTexture: 'glass',
    showCoords: true,
    showLegalGuides: true,
    boardRadius: 'pill',
    animSpeed: 'smooth',
  },
  {
    id: 'noble-walnut',
    name: 'Madeira Nobre',
    category: 'featured',
    badge: '🪵 Madeira',
    pageBg: '#17100b',
    cardBg: '#261b13',
    cardBorder: '#473223',
    accent: '#e6a74c',
    text: '#fbf3e8',
    mutedText: '#c3ad97',
    boardLight: '#edd4b0',
    boardDark: '#9e6b43',
    lastMove: '#f5d547',
    premove: '#dc2626',
    pieceStyle: 'governor',
    boardTexture: 'wood',
    ...BASE_DEFAULTS,
  },
  {
    id: 'royal-marble',
    name: 'Pedra & Mármore',
    category: 'featured',
    badge: '🪨 Pedra',
    pageBg: '#101318',
    cardBg: '#1b2029',
    cardBorder: '#323a4a',
    accent: '#93c5fd',
    text: '#f8fafc',
    mutedText: '#94a3b8',
    boardLight: '#e5e7eb',
    boardDark: '#64748b',
    lastMove: '#60a5fa',
    premove: '#f43f5e',
    pieceStyle: 'maestro',
    boardTexture: 'stone',
    ...BASE_DEFAULTS,
  },
  {
    id: 'medieval-castle',
    name: 'Castelo Medieval',
    category: 'featured',
    badge: '🏰 Medieval',
    pageBg: '#161210',
    cardBg: '#241e1a',
    cardBorder: '#44372d',
    accent: '#d97706',
    text: '#f7efe3',
    mutedText: '#b8a594',
    boardLight: '#dfd1b6',
    boardDark: '#6e5c4f',
    lastMove: '#f59e0b',
    premove: '#b91c1c',
    pieceStyle: 'fantasy',
    boardTexture: 'medieval',
    ...BASE_DEFAULTS,
  },
  {
    id: 'retro-clash',
    name: 'Arena Clash',
    category: 'featured',
    badge: '👑 Clash',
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
    boardTexture: 'matte',
    ...BASE_DEFAULTS,
  },
  {
    id: 'obsidian-gold',
    name: 'Obsidiana Ouro',
    category: 'featured',
    badge: '✨ Luxo',
    pageBg: '#0a0a0c',
    cardBg: '#151519',
    cardBorder: '#2e2920',
    accent: '#f59e0b',
    text: '#fafaf9',
    mutedText: '#a1a1aa',
    boardLight: '#e7e0d0',
    boardDark: '#524b42',
    lastMove: '#fbbf24',
    premove: '#ef4444',
    pieceStyle: 'staunty',
    boardTexture: 'stone',
    ...BASE_DEFAULTS,
  },

  // Colorblind-safe & Accessibility themes (under "Mais Temas")
  {
    id: 'cb-deutan',
    name: 'Daltônico (Azul/Âmbar)',
    category: 'colorblind',
    badge: '👁️ Deutan/Protan',
    pageBg: '#0e1420',
    cardBg: '#182234',
    cardBorder: '#2e405e',
    accent: '#f59e0b',
    text: '#f8fafc',
    mutedText: '#cbd5e1',
    boardLight: '#f1f5f9',
    boardDark: '#3b6ea5',
    lastMove: '#f59e0b',
    premove: '#d946ef',
    arrowRed: '#e66101',
    arrowBlue: '#0072b2',
    arrowGreen: '#cc79a7',
    pieceStyle: 'california',
    boardTexture: 'matte',
    showCoords: true,
    showLegalGuides: true,
    boardRadius: 'rounded',
    animSpeed: 'fast',
  },
  {
    id: 'cb-tritan',
    name: 'Daltônico (Tritanopia)',
    category: 'colorblind',
    badge: '👁️ Tritan',
    pageBg: '#111618',
    cardBg: '#1c2428',
    cardBorder: '#324249',
    accent: '#f43f5e',
    text: '#f8fafc',
    mutedText: '#cbd5e1',
    boardLight: '#fef3c7',
    boardDark: '#0f766e',
    lastMove: '#fb7185',
    premove: '#38bdf8',
    arrowRed: '#e11d48',
    arrowBlue: '#0284c7',
    arrowGreen: '#14b8a6',
    pieceStyle: 'cburnett',
    boardTexture: 'matte',
    showCoords: true,
    showLegalGuides: true,
    boardRadius: 'rounded',
    animSpeed: 'fast',
  },
  {
    id: 'cb-high-contrast',
    name: 'Alto Contraste',
    category: 'colorblind',
    badge: '👁️ Acessível',
    pageBg: '#000000',
    cardBg: '#121212',
    cardBorder: '#525252',
    accent: '#facc15',
    text: '#ffffff',
    mutedText: '#d4d4d4',
    boardLight: '#ffffff',
    boardDark: '#52525b',
    lastMove: '#facc15',
    premove: '#38bdf8',
    arrowRed: '#facc15',
    arrowBlue: '#38bdf8',
    arrowGreen: '#f472b6',
    pieceStyle: 'california',
    boardTexture: 'matte',
    showCoords: true,
    showLegalGuides: true,
    boardRadius: 'sharp',
    animSpeed: 'fast',
  },

  // More elaborate themes
  {
    id: 'emerald-stone',
    name: 'Jade & Granito',
    category: 'elaborate',
    badge: '🪨 Pedra',
    pageBg: '#0b1714',
    cardBg: '#132621',
    cardBorder: '#24473e',
    accent: '#34d399',
    text: '#ecfdf5',
    mutedText: '#9cc7b8',
    boardLight: '#e2f1ea',
    boardDark: '#2f6f5e',
    lastMove: '#fbbf24',
    premove: '#f43f5e',
    pieceStyle: 'maestro',
    boardTexture: 'stone',
    ...BASE_DEFAULTS,
  },
  {
    id: 'midnight-neon',
    name: 'Meia-Noite Neon',
    category: 'elaborate',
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
    boardTexture: 'matte',
    ...BASE_DEFAULTS,
  },
  {
    id: 'sakura-zen',
    name: 'Cerejeira Zen',
    category: 'elaborate',
    badge: '🪵 Madeira',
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
    boardTexture: 'wood',
    ...BASE_DEFAULTS,
  },
];

const THEME_KEY = 'eleitochess_theme_v3';
const VALID_STYLES = new Set<string>(PIECE_SKINS.map((s) => s.id));

export function loadSavedTheme(): EleitoTheme {
  try {
    const raw =
      localStorage.getItem(THEME_KEY) ||
      localStorage.getItem('eleitochess_theme_v2') ||
      localStorage.getItem('eleitochess_theme_v1');
    if (!raw) return PRESET_THEMES[0];
    const parsed = JSON.parse(raw) as Partial<EleitoTheme>;
    return {
      ...PRESET_THEMES[0],
      ...parsed,
      pieceStyle: VALID_STYLES.has(String(parsed.pieceStyle))
        ? (parsed.pieceStyle as PieceStyle)
        : 'staunty',
      boardTexture:
        parsed.boardTexture === 'wood' ||
        parsed.boardTexture === 'stone' ||
        parsed.boardTexture === 'medieval' ||
        parsed.boardTexture === 'glass'
          ? parsed.boardTexture
          : 'matte',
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

  document.documentElement.dataset.boardTexture = theme.boardTexture || 'matte';
  document.documentElement.dataset.uiGlass = theme.boardTexture === 'glass' ? 'on' : 'off';

  const radius =
    theme.boardRadius === 'sharp' ? '2px' : theme.boardRadius === 'pill' ? '20px' : '12px';
  root.setProperty('--board-radius', radius);

  const anim =
    theme.animSpeed === 'instant' ? '0ms' : theme.animSpeed === 'smooth' ? '150ms' : '85ms';
  root.setProperty('--piece-anim-ms', anim);
}
