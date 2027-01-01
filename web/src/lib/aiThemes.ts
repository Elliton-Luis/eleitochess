import {
  PIECE_SKINS,
  PRESET_THEMES,
  type AnimSpeed,
  type BoardRadius,
  type BoardTexture,
  type EleitoTheme,
  type PieceStyle,
} from './themes.ts';

const CUSTOM_THEMES_KEY = 'eleitochess_ai_themes_v1';
const MAX_CUSTOM_THEMES = 24;

const VALID_PIECE_STYLES = new Set<PieceStyle>(PIECE_SKINS.map((s) => s.id));
const VALID_TEXTURES = new Set<BoardTexture>(['matte', 'wood', 'stone', 'medieval', 'glass']);
const VALID_RADII = new Set<BoardRadius>(['sharp', 'rounded', 'pill']);
const VALID_ANIM_SPEEDS = new Set<AnimSpeed>(['instant', 'fast', 'smooth']);

export const AI_IDEA_CHIPS: ReadonlyArray<{ label: string; idea: string }> = [
  { label: '⚡ Cyberpunk Neon', idea: 'Cyberpunk neon roxo e ciano futurista' },
  { label: '⛩️ Samurai Dourado', idea: 'Samurai japonês noturno preto, carmesim e dourado' },
  { label: '🌊 Abismo Oceânico', idea: 'Oceano profundo azul turquesa com areia clara' },
  { label: '☕ Café Retrô', idea: 'Cafeteria vintage aconchegante marrom espresso e creme' },
  { label: '🏜️ Faraó Egípcio', idea: 'Templo egípcio com areia dourada, lápis-lazúli e obsidiana' },
  { label: '🌌 Nebulosa Cósmica', idea: 'Galáxia espacial índigo profundo com estrelas prateadas' },
];

export const SAMPLE_AI_PACKS: ReadonlyArray<{ label: string; json: string }> = [
  {
    label: '⚡ Cyberpunk Neon',
    json: JSON.stringify(
      {
        format: 'eleitochess-theme-v1',
        name: 'Cyberpunk 2099',
        badge: '⚡ IA Neon',
        pageBg: '#090714',
        cardBg: '#130f26',
        cardBorder: '#31235c',
        accent: '#00f5d4',
        text: '#f5f3ff',
        mutedText: '#a79cc8',
        boardLight: '#d7d2f2',
        boardDark: '#3b2870',
        lastMove: '#00f5d4',
        premove: '#ff2a85',
        arrowRed: '#ff2a85',
        arrowBlue: '#00d4ff',
        arrowGreen: '#00f5a0',
        pieceStyle: 'minimal',
        boardTexture: 'stone',
        boardRadius: 'rounded',
        animSpeed: 'fast',
      },
      null,
      2
    ),
  },
  {
    label: '⛩️ Samurai Dourado',
    json: JSON.stringify(
      {
        format: 'eleitochess-theme-v1',
        name: 'Shogun Carmesim',
        badge: '⛩️ IA Samurai',
        pageBg: '#120b0c',
        cardBg: '#1f1315',
        cardBorder: '#472529',
        accent: '#f59e0b',
        text: '#fdf4e7',
        mutedText: '#c7aba3',
        boardLight: '#efe0c4',
        boardDark: '#7c242b',
        lastMove: '#fbbf24',
        premove: '#ef4444',
        arrowRed: '#f43f5e',
        arrowBlue: '#38bdf8',
        arrowGreen: '#34d399',
        pieceStyle: 'fantasy',
        boardTexture: 'wood',
        boardRadius: 'rounded',
        animSpeed: 'smooth',
      },
      null,
      2
    ),
  },
];

/**
 * Generates a self-contained prompt that teaches any AI (ChatGPT, Gemini, Claude, etc.)
 * to output a strictly valid EleitoChess Theme Pack JSON ready to paste and import.
 */
export function buildAiThemePrompt(userIdea: string): string {
  const ideaLine = userIdea.trim()
    ? `TEMA DESEJADO PELO JOGADOR: "${userIdea.trim()}"`
    : 'TEMA DESEJADO PELO JOGADOR: [ESCREVA AQUI SUA IDEIA — ex: Cyberpunk roxo, Castelo de gelo, Café retrô, Deserto dourado...]';

  return `Você é um designer especialista de UI/UX criando um Pacote de Tema oficial para o jogo de xadrez EleitoChess.

${ideaLine}

REGRAS OBRIGATÓRIAS:
1. Responda APENAS com um único bloco JSON válido (sem comentários dentro do JSON).
2. Todas as cores DEVEM estar no formato hexadecimal de 6 dígitos ("#RRGGBB").
3. Garanta ALTO CONTRASTE e legibilidade:
   - "text" deve ter forte contraste contra "pageBg" e "cardBg".
   - "boardLight" (casa clara) e "boardDark" (casa escura) precisam ter bom contraste entre si E permitir enxergar claramente tanto peças BRANCAS quanto peças PRETAS!
4. Escolha valores válidos apenas das listas abaixo:
   - "pieceStyle": "staunty" | "maestro" | "fantasy" | "governor" | "california" | "cburnett" | "glass" | "royal" | "pixel" | "minimal"
   - "boardTexture": "matte" | "wood" | "stone" | "medieval" | "glass" (dica: "glass" ativa vidro translúcido estilo Apple; use "matte", "wood", "stone" ou "medieval" para destacar cores vivas nas casas)
   - "boardRadius": "sharp" | "rounded" | "pill"
   - "animSpeed": "instant" | "fast" | "smooth"

FORMATO EXATO DO JSON (preencha todos os campos):
\`\`\`json
{
  "format": "eleitochess-theme-v1",
  "name": "Nome Curto do Tema (máx 28 chars)",
  "badge": "✨ Emoji + Tag curta",
  "pageBg": "#121318",
  "cardBg": "#1c1e26",
  "cardBorder": "#323646",
  "accent": "#81b64c",
  "text": "#f8fafc",
  "mutedText": "#94a3b8",
  "boardLight": "#ececd4",
  "boardDark": "#6b8e55",
  "lastMove": "#f6f669",
  "premove": "#ef4444",
  "arrowRed": "#ef4444",
  "arrowBlue": "#3b82f6",
  "arrowGreen": "#22c55e",
  "pieceStyle": "staunty",
  "boardTexture": "matte",
  "boardRadius": "rounded",
  "animSpeed": "fast"
}
\`\`\``;
}

/** Strictly sanitize hex color (#RGB or #RRGGBB -> #rrggbb). Blocks CSS injection! */
function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  const shortMatch = trimmed.match(/^#([0-9a-fA-F]{3})$/);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  const fullMatch = trimmed.match(/^#([0-9a-fA-F]{6})$/);
  if (fullMatch) {
    return `#${fullMatch[1]}`.toLowerCase();
  }
  return fallback;
}

function sanitizeLabel(value: unknown, maxLen: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const clean = value
    .replace(/[<>{}\r\n\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
  return clean || fallback;
}

function hexLuminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = hexLuminance(hexA);
  const l2 = hexLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Extract the first balanced JSON object even if wrapped in prose or ```json fences */
function extractJsonObject(raw: string): string | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw.trim();
  const start = candidate.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < candidate.length; i++) {
    const ch = candidate[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return candidate.slice(start, i + 1);
      }
    }
  }
  return null;
}

export interface ParsedAiThemeResult {
  ok: true;
  theme: EleitoTheme;
  warnings: string[];
}

export interface ParsedAiThemeError {
  ok: false;
  error: string;
}

export function parseAiThemePack(rawInput: string): ParsedAiThemeResult | ParsedAiThemeError {
  if (!rawInput.trim()) {
    return { ok: false, error: 'Cole o JSON gerado pela IA para visualizar e importar.' };
  }

  const jsonStr = extractJsonObject(rawInput);
  if (!jsonStr) {
    return {
      ok: false,
      error: 'Não encontrei um bloco JSON válido `{ ... }`. Copie a resposta da IA com o JSON do tema.',
    };
  }

  let parsed: Record<string, unknown>;
  try {
    const obj: unknown = JSON.parse(jsonStr);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      return { ok: false, error: 'O JSON precisa ser um objeto com as cores do tema.' };
    }
    parsed = obj as Record<string, unknown>;
  } catch {
    return {
      ok: false,
      error: 'JSON com erro de sintaxe (ex: vírgula sobrando ou aspas faltando). Peça à IA para reenviar só o JSON puro.',
    };
  }

  // Require at least 2 recognizable theme fields so random JSON isn't silently accepted
  const knownKeys = ['boardLight', 'boardDark', 'pageBg', 'cardBg', 'accent', 'name'];
  const matches = knownKeys.filter((k) => k in parsed).length;
  if (matches < 2) {
    return {
      ok: false,
      error: 'Esse JSON não parece ser um pacote de tema EleitoChess (faltam campos como boardLight, boardDark, pageBg).',
    };
  }

  const base = PRESET_THEMES[0];
  const warnings: string[] = [];

  const pageBg = sanitizeHexColor(parsed.pageBg, base.pageBg);
  const cardBg = sanitizeHexColor(parsed.cardBg, base.cardBg);
  const cardBorder = sanitizeHexColor(parsed.cardBorder, base.cardBorder);
  const accent = sanitizeHexColor(parsed.accent, base.accent);
  let text = sanitizeHexColor(parsed.text, base.text);
  let mutedText = sanitizeHexColor(parsed.mutedText, base.mutedText);
  const boardLight = sanitizeHexColor(parsed.boardLight, base.boardLight);
  const boardDark = sanitizeHexColor(parsed.boardDark, base.boardDark);
  const lastMove = sanitizeHexColor(parsed.lastMove, base.lastMove);
  const premove = sanitizeHexColor(parsed.premove, base.premove);
  const arrowRed = sanitizeHexColor(parsed.arrowRed, base.arrowRed);
  const arrowBlue = sanitizeHexColor(parsed.arrowBlue, base.arrowBlue);
  const arrowGreen = sanitizeHexColor(parsed.arrowGreen, base.arrowGreen);

  // Auto-Contrast Guard: ensure UI text never becomes unreadable!
  if (contrastRatio(text, cardBg) < 4.2) {
    const darkBg = hexLuminance(cardBg) < 0.35;
    text = darkBg ? '#f8fafc' : '#0f172a';
    mutedText = darkBg ? '#b4bccb' : '#475569';
    warnings.push('Ajustamos automaticamente a cor do texto para manter ótima legibilidade.');
  }

  if (contrastRatio(boardLight, boardDark) < 1.35) {
    warnings.push('As casas claras e escuras ficaram muito parecidas — você pode ajustar no editor de cores depois.');
  }

  const pieceStyle: PieceStyle = VALID_PIECE_STYLES.has(parsed.pieceStyle as PieceStyle)
    ? (parsed.pieceStyle as PieceStyle)
    : 'staunty';

  const boardTexture: BoardTexture = VALID_TEXTURES.has(parsed.boardTexture as BoardTexture)
    ? (parsed.boardTexture as BoardTexture)
    : 'matte';

  const boardRadius: BoardRadius = VALID_RADII.has(parsed.boardRadius as BoardRadius)
    ? (parsed.boardRadius as BoardRadius)
    : 'rounded';

  const animSpeed: AnimSpeed = VALID_ANIM_SPEEDS.has(parsed.animSpeed as AnimSpeed)
    ? (parsed.animSpeed as AnimSpeed)
    : 'fast';

  const name = sanitizeLabel(parsed.name, 30, 'Tema IA');
  const rawBadge = sanitizeLabel(parsed.badge, 24, '✨ Tema IA');
  const badge = rawBadge.includes('IA') ? rawBadge : `✨ ${rawBadge}`;

  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 18);

  const theme: EleitoTheme = {
    id: `ai-${slug || 'pack'}-${Date.now().toString(36).slice(-4)}`,
    name,
    category: 'custom',
    badge,
    pageBg,
    cardBg,
    cardBorder,
    accent,
    text,
    mutedText,
    boardLight,
    boardDark,
    lastMove,
    premove,
    arrowRed,
    arrowBlue,
    arrowGreen,
    pieceStyle,
    boardTexture,
    showCoords: parsed.showCoords !== false,
    showLegalGuides: parsed.showLegalGuides !== false,
    boardRadius,
    animSpeed,
  };

  return { ok: true, theme, warnings };
}

export function loadCustomThemes(): EleitoTheme[] {
  try {
    const raw = localStorage.getItem(CUSTOM_THEMES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((item): item is EleitoTheme => Boolean(item && typeof item.id === 'string' && typeof item.name === 'string'))
      .slice(0, MAX_CUSTOM_THEMES)
      .map((item) => ({
        ...PRESET_THEMES[0],
        ...item,
        category: 'custom' as const,
        pieceStyle: VALID_PIECE_STYLES.has(item.pieceStyle) ? item.pieceStyle : 'staunty',
        boardTexture: VALID_TEXTURES.has(item.boardTexture) ? item.boardTexture : 'matte',
      }));
  } catch {
    return [];
  }
}

export function saveCustomTheme(theme: EleitoTheme): EleitoTheme[] {
  const existing = loadCustomThemes();
  const normalized: EleitoTheme = {
    ...theme,
    category: 'custom',
    badge: theme.badge || '✨ Tema IA',
  };
  const next = [normalized, ...existing.filter((t) => t.id !== normalized.id)].slice(
    0,
    MAX_CUSTOM_THEMES
  );
  localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify(next));
  return next;
}

export function deleteCustomTheme(id: string): EleitoTheme[] {
  const next = loadCustomThemes().filter((t) => t.id !== id);
  localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify(next));
  return next;
}

export function exportThemeAsPackJson(theme: EleitoTheme): string {
  return JSON.stringify(
    {
      format: 'eleitochess-theme-v1',
      name: theme.name,
      badge: theme.badge ?? '✨ Personalizado',
      pageBg: theme.pageBg,
      cardBg: theme.cardBg,
      cardBorder: theme.cardBorder,
      accent: theme.accent,
      text: theme.text,
      mutedText: theme.mutedText,
      boardLight: theme.boardLight,
      boardDark: theme.boardDark,
      lastMove: theme.lastMove,
      premove: theme.premove,
      arrowRed: theme.arrowRed,
      arrowBlue: theme.arrowBlue,
      arrowGreen: theme.arrowGreen,
      pieceStyle: theme.pieceStyle,
      boardTexture: theme.boardTexture,
      boardRadius: theme.boardRadius,
      animSpeed: theme.animSpeed,
    },
    null,
    2
  );
}
