import {
  CLASSIC_FEN,
  validateMoveSequenceFromFen,
  type Color,
} from '@eleitochess/shared';
import type { ChessPuzzle, OpeningLesson } from './trainingData.ts';

const AI_PUZZLES_KEY = 'eleitochess_ai_puzzles_v1';
const AI_OPENINGS_KEY = 'eleitochess_ai_openings_v1';
const RUSH_RECORDS_KEY = 'eleitochess_rush_records_v1';
const VISION_RECORDS_KEY = 'eleitochess_vision_records_v1';

const MAX_AI_PUZZLES = 40;
const MAX_AI_OPENINGS = 16;

export const AI_PUZZLE_IDEA_CHIPS: ReadonlyArray<{ label: string; idea: string }> = [
  { label: '🏰 Mates de Torre', idea: '5 puzzles de xeque-mate com sacrifício de Torre' },
  { label: '♞ Garfos de Cavalo', idea: '5 puzzles de garfo de Cavalo e mate sufocado' },
  { label: '👑 Sacrifícios de Dama', idea: '5 mates em 2 sacrificando a Dama' },
  { label: '⚡ Mates em 1 rápidos', idea: '6 mates em 1 para aquecimento rápido' },
];

export const AI_OPENING_IDEA_CHIPS: ReadonlyArray<{ label: string; idea: string }> = [
  { label: '🐍 Gambito Stafford', idea: 'Gambito Stafford para as Pretas (1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nc6)' },
  { label: '🐉 Siciliana Dragão', idea: 'Defesa Siciliana Variante Dragão para as Pretas' },
  { label: '⚔️ Gambito do Rei', idea: 'Gambito do Rei (1. e4 e5 2. f4) para as Brancas' },
  { label: '🛡️ Defesa Francesa', idea: 'Defesa Francesa Clássica para as Pretas' },
];

export const SAMPLE_AI_PUZZLE_PACK_JSON = JSON.stringify(
  {
    format: 'eleitochess-puzzles-v1',
    puzzles: [
      {
        title: '🏰 Mate da Fileira do Fundo',
        subtitle: 'Torre invade a 8ª fileira sem escapatória!',
        difficulty: 'Fácil',
        fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
        solution: ['Rd8#'],
        hint: 'O Rei preto está preso atrás dos próprios peões!',
        explanation: 'Rd8# — Mate clássico da fileira do fundo (corredor).',
      },
      {
        title: '🏰 Escadinha Relâmpago',
        subtitle: 'Torre fecha o cerco na 8ª fileira!',
        difficulty: 'Fácil',
        fen: '6k1/1R6/8/8/8/8/8/R5K1 w - - 0 1',
        solution: ['Ra8#'],
        hint: 'A Torre em b7 corta a 7ª fileira; use a Torre de a1!',
        explanation: 'Ra8# — Mate da escadinha na última fileira.',
      },
      {
        title: '👑 Sacrifício de Dama + Mate',
        subtitle: 'Sacrifique a Dama em e8 para forçar o mate de Torre!',
        difficulty: 'Médio',
        fen: '4rrk1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1',
        solution: ['Qxe8', 'Rxe8', 'Rxe8#'],
        hint: 'Sobrecarga na 8ª fileira — comece sacrificando a Dama em e8!',
        explanation: '1. Qxe8! Rxe8 2. Rxe8# — Sobrecarga letal na última fileira!',
      },
    ],
  },
  null,
  2
);

export const SAMPLE_AI_OPENING_PACK_JSON = JSON.stringify(
  {
    format: 'eleitochess-opening-v1',
    name: '🐍 Gambito Stafford (IA)',
    tag: 'Armadilha Selvagem · Pretas',
    playerColor: 'b',
    description:
      'Gambito agressivo popularizado por Eric Rosen: sacrifica o peão de e5 para desenvolver peças em velocidade máxima!',
    goal: 'Aprenda a montar o Stafford e apontar Bispo e Cavalo direto para o Rei branco.',
    steps: [
      { move: 'e4', note: 'As Brancas abrem com 1. e4.' },
      { move: 'e5', note: 'Respondemos simetricamente com 1... e5.' },
      { move: 'Nf3', note: 'As Brancas atacam e5 com o Cavalo.' },
      { move: 'Nf6', note: '2... Nf6 — Defesa Petroff (isca para o Stafford!).' },
      { move: 'Nxe5', note: 'As Brancas capturam o peão de e5.' },
      { move: 'Nc6', note: '🐍 3... Nc6!! O Gambito Stafford! Oferece a troca do Cavalo para abrir todas as linhas!' },
      { move: 'Nxc6', note: 'As Brancas aceitam a troca em c6.' },
      { move: 'dxc6', note: '4... dxc6! Abre a diagonal do Bispo de c8 e a coluna d para a Dama!' },
      { move: 'd3', note: 'As Brancas defendem e4 com 5. d3.' },
      { move: 'Bc5', note: '5... Bc5! Mira f2 imediatamente e prepara Ng4 com ataque explosivo!' },
    ],
  },
  null,
  2
);

export function buildAiPuzzlePackPrompt(userIdea: string): string {
  const ideaLine = userIdea.trim()
    ? `TEMA DOS PUZZLES PEDIDOS: "${userIdea.trim()}"`
    : 'TEMA DOS PUZZLES PEDIDOS: [ESCREVA AQUI — ex: 5 mates em 1 ou 2 com sacrifício de Torre]';

  return `Você é um Mestre Internacional de xadrez criando um Pacote de Puzzles para o EleitoChess.

${ideaLine}

REGRAS CRÍTICAS (O ELEITOCHESS VALIDA CADA FEN E LANCE NO MOTOR CHESS.JS):
1. Responda APENAS com um único bloco JSON válido.
2. Cada FEN deve ser 100% legal (exatamente 1 Rei branco e 1 Rei preto, lado que NÃO joga não pode estar em xeque).
3. O array "solution" deve conter lances 100% legais em notação algébrica SAN (ex: ["Qh7#", ...] ou ["Qg8+", "Rxg8", "Nf7#"]) ou UCI (ex: ["c4g8", "a8g8", "h6f7"]).
4. Prefira puzzles táticos curtos e verificáveis (1 a 3 lances do jogador = 1, 3 ou 5 meias-jogadas no array).

FORMATO EXATO:
\`\`\`json
{
  "format": "eleitochess-puzzles-v1",
  "puzzles": [
    {
      "title": "🎯 Nome do Puzzle",
      "subtitle": "Desafio curto de 1 linha",
      "difficulty": "Fácil | Médio | Difícil",
      "fen": "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
      "solution": ["Rd8#"],
      "hint": "Dica sem entregar a casa exata",
      "explanation": "Explicação curta do porquê esse lance vence"
    }
  ]
}
\`\`\``;
}

export function buildAiOpeningPackPrompt(userIdea: string): string {
  const ideaLine = userIdea.trim()
    ? `ABERTURA PEDIDA PELO JOGADOR: "${userIdea.trim()}"`
    : 'ABERTURA PEDIDA PELO JOGADOR: [ESCREVA AQUI — ex: Gambito Stafford, Defesa Francesa, Siciliana Dragão...]';

  return `Você é um treinador de xadrez criando uma Lição Interativa de Abertura para o EleitoChess.

${ideaLine}

REGRAS CRÍTICAS (VALIDAÇÃO AUTOMÁTICA NO CHESS.JS):
1. Responda APENAS com um único bloco JSON válido.
2. "playerColor" deve ser "w" (Brancas) ou "b" (Pretas).
3. "steps" começa SEMPRE da posição inicial clássica do xadrez, alternando Brancas e Pretas (índice 0 = lance 1 das Brancas, índice 1 = lance 1 das Pretas, etc.) com 6 a 14 meias-jogadas 100% legais.
4. Cada passo usa notação SAN padrão (ex: "e4", "Nf3", "Bc5", "O-O") e uma explicação curta em português em "note".

FORMATO EXATO:
\`\`\`json
{
  "format": "eleitochess-opening-v1",
  "name": "📖 Nome da Abertura",
  "tag": "Estilo · Brancas ou Pretas",
  "playerColor": "w",
  "description": "Resumo em 1 frase do plano da abertura",
  "goal": "Objetivo principal para o aluno lembrar",
  "steps": [
    { "move": "e4", "note": "Explicação do lance 1 das Brancas" },
    { "move": "e5", "note": "Resposta das Pretas" }
  ]
}
\`\`\``;
}

function extractFirstJson(raw: string): string | null {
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
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return candidate.slice(start, i + 1);
    }
  }
  return null;
}

function cleanText(val: unknown, maxLen: number, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const s = val.replace(/[<>{}\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
  return s || fallback;
}

export interface ParsedAiPuzzlesResult {
  ok: true;
  puzzles: ChessPuzzle[];
  rejected: string[];
}

export function parseAndValidateAiPuzzlePack(
  raw: string
): ParsedAiPuzzlesResult | { ok: false; error: string } {
  const jsonStr = extractFirstJson(raw);
  if (!jsonStr) {
    return { ok: false, error: 'Não encontrei um bloco JSON válido `{ ... }`.' };
  }

  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(jsonStr) as Record<string, unknown>;
  } catch {
    return { ok: false, error: 'Erro de sintaxe no JSON. Peça à IA para reenviar JSON puro.' };
  }

  const rawList = Array.isArray(obj.puzzles)
    ? obj.puzzles
    : typeof obj.fen === 'string' && Array.isArray(obj.solution)
      ? [obj]
      : null;

  if (!rawList || rawList.length === 0) {
    return { ok: false, error: 'O JSON precisa conter uma lista `"puzzles": [...]` com `fen` e `solution`.' };
  }

  const puzzles: ChessPuzzle[] = [];
  const rejected: string[] = [];

  rawList.slice(0, 20).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      rejected.push(`Puzzle #${idx + 1}: formato inválido.`);
      return;
    }
    const item = entry as Record<string, unknown>;
    const fen = typeof item.fen === 'string' ? item.fen.trim() : '';
    const sol = Array.isArray(item.solution) ? item.solution.map(String) : [];
    const title = cleanText(item.title, 48, `✨ Puzzle IA #${idx + 1}`);

    if (!fen || sol.length === 0) {
      rejected.push(`${title}: faltando FEN ou solução.`);
      return;
    }

    const check = validateMoveSequenceFromFen(fen, sol);
    if (!check.ok) {
      rejected.push(`${title}: ${check.error}`);
      return;
    }

    puzzles.push({
      id: `ai-puz-${Date.now().toString(36)}-${idx}`,
      category: check.normalizedUcis.length === 1 && check.endsInMate ? 'mate1' : 'patterns',
      title,
      subtitle: cleanText(item.subtitle, 96, 'Puzzle personalizado gerado por IA'),
      difficulty: cleanText(item.difficulty, 18, 'IA'),
      themes: ['IA Custom'],
      fen,
      playerColor: check.turn,
      solution: check.normalizedUcis,
      hint: cleanText(item.hint, 130, 'Procure xeques, capturas e peças desprotegidas!'),
      explanation: cleanText(item.explanation, 160, 'Sequência validada no motor oficial de xadrez!'),
    });
  });

  if (puzzles.length === 0) {
    return {
      ok: false,
      error: `Nenhum puzzle passou na validação do motor de xadrez: ${rejected.slice(0, 2).join(' | ')}`,
    };
  }

  return { ok: true, puzzles, rejected };
}

export function parseAndValidateAiOpeningPack(
  raw: string
): { ok: true; opening: OpeningLesson } | { ok: false; error: string } {
  const jsonStr = extractFirstJson(raw);
  if (!jsonStr) {
    return { ok: false, error: 'Não encontrei um bloco JSON válido `{ ... }`.' };
  }

  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(jsonStr) as Record<string, unknown>;
  } catch {
    return { ok: false, error: 'Erro de sintaxe no JSON. Peça à IA para reenviar JSON puro.' };
  }

  if (!Array.isArray(obj.steps) || obj.steps.length < 2) {
    return { ok: false, error: 'O JSON de abertura precisa ter `"steps"` com pelo menos 2 lances.' };
  }

  const rawSteps = obj.steps.slice(0, 24) as Array<Record<string, unknown>>;
  const moveTokens = rawSteps.map((s) => String(s?.move ?? s?.uci ?? '').trim());
  const check = validateMoveSequenceFromFen(CLASSIC_FEN, moveTokens);
  if (!check.ok) {
    return { ok: false, error: `Abertura recusada pelo motor: ${check.error}` };
  }

  const playerColor: Color = obj.playerColor === 'b' ? 'b' : 'w';
  const opening: OpeningLesson = {
    id: `ai-open-${Date.now().toString(36)}`,
    name: cleanText(obj.name, 44, '✨ Abertura IA'),
    tag: cleanText(obj.tag, 32, `IA · ${playerColor === 'w' ? 'Brancas' : 'Pretas'}`),
    playerColor,
    description: cleanText(obj.description, 150, 'Abertura personalizada importada via IA.'),
    goal: cleanText(obj.goal, 150, 'Pratique a sequência e depois clique em Jogar daqui vs Bot!'),
    steps: check.normalizedUcis.map((uci, i) => ({
      uci,
      note: cleanText(rawSteps[i]?.note, 160, `Lance ${i + 1} da abertura.`),
    })),
  };

  return { ok: true, opening };
}

export function loadAiPuzzles(): ChessPuzzle[] {
  try {
    const raw = localStorage.getItem(AI_PUZZLES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.slice(0, MAX_AI_PUZZLES) : [];
  } catch {
    return [];
  }
}

export function saveAiPuzzles(incoming: ChessPuzzle[]): ChessPuzzle[] {
  const next = [...incoming, ...loadAiPuzzles()].slice(0, MAX_AI_PUZZLES);
  localStorage.setItem(AI_PUZZLES_KEY, JSON.stringify(next));
  return next;
}

export function deleteAiPuzzle(id: string): ChessPuzzle[] {
  const next = loadAiPuzzles().filter((p) => p.id !== id);
  localStorage.setItem(AI_PUZZLES_KEY, JSON.stringify(next));
  return next;
}

export function loadAiOpenings(): OpeningLesson[] {
  try {
    const raw = localStorage.getItem(AI_OPENINGS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.slice(0, MAX_AI_OPENINGS) : [];
  } catch {
    return [];
  }
}

export function saveAiOpening(opening: OpeningLesson): OpeningLesson[] {
  const next = [opening, ...loadAiOpenings().filter((o) => o.id !== opening.id)].slice(
    0,
    MAX_AI_OPENINGS
  );
  localStorage.setItem(AI_OPENINGS_KEY, JSON.stringify(next));
  return next;
}

export function deleteAiOpening(id: string): OpeningLesson[] {
  const next = loadAiOpenings().filter((o) => o.id !== id);
  localStorage.setItem(AI_OPENINGS_KEY, JSON.stringify(next));
  return next;
}

// ===== Puzzle Rush Records + PNG Share Card =====

export interface RushRecords {
  best3Min: number;
  bestSurvival: number;
}

export function loadRushRecords(): RushRecords {
  try {
    const raw = localStorage.getItem(RUSH_RECORDS_KEY);
    if (!raw) return { best3Min: 0, bestSurvival: 0 };
    const p = JSON.parse(raw) as Partial<RushRecords>;
    return {
      best3Min: Math.max(0, Number(p.best3Min) || 0),
      bestSurvival: Math.max(0, Number(p.bestSurvival) || 0),
    };
  } catch {
    return { best3Min: 0, bestSurvival: 0 };
  }
}

export function saveRushRecord(mode: '3min' | 'survival', score: number): RushRecords {
  const cur = loadRushRecords();
  const next: RushRecords = {
    best3Min: mode === '3min' ? Math.max(cur.best3Min, score) : cur.best3Min,
    bestSurvival: mode === 'survival' ? Math.max(cur.bestSurvival, score) : cur.bestSurvival,
  };
  localStorage.setItem(RUSH_RECORDS_KEY, JSON.stringify(next));
  return next;
}

export function downloadRushRecordCardPng(params: {
  mode: '3min' | 'survival';
  score: number;
  best: number;
  maxCombo: number;
  playerName: string;
}): void {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, 960, 540);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.55, '#1e1b4b');
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 540);

  // Subtle glow accents
  ctx.fillStyle = 'rgba(129, 182, 76, 0.16)';
  ctx.beginPath();
  ctx.arc(820, 110, 180, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 912, 492);

  ctx.fillStyle = '#a3e635';
  ctx.font = 'bold 26px Inter, system-ui, sans-serif';
  ctx.fillText('⚡ ELEITOCHESS · PUZZLE RUSH', 56, 86);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px Inter, system-ui, sans-serif';
  ctx.fillText(
    params.mode === '3min' ? 'Modo Corrida 3 Minutos (3 Vidas)' : 'Modo Sobrevivência (3 Vidas)',
    56,
    124
  );

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 132px Inter, system-ui, sans-serif';
  ctx.fillText(String(params.score), 56, 290);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 28px Inter, system-ui, sans-serif';
  ctx.fillText('PUZZLES RESOLVIDOS', 56, 336);

  ctx.fillStyle = '#facc15';
  ctx.font = '800 28px Inter, system-ui, sans-serif';
  ctx.fillText(`🏆 Recorde pessoal: ${params.best}`, 56, 412);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 24px Inter, system-ui, sans-serif';
  ctx.fillText(`🔥 Maior sequência: ${params.maxCombo}x`, 56, 456);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(params.playerName || 'Jogador EleitoChess', 904, 456);
  ctx.fillStyle = '#64748b';
  ctx.font = '600 18px Inter, system-ui, sans-serif';
  ctx.fillText('eleitochess.vercel.app', 904, 488);

  const link = document.createElement('a');
  link.download = `eleitochess-rush-${params.score}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

// ===== 30s Board Vision Trainer (Coordinates + Hanging Piece Radar) =====

export interface VisionRecords {
  bestCoords: number;
  bestHanging: number;
}

export function loadVisionRecords(): VisionRecords {
  try {
    const raw = localStorage.getItem(VISION_RECORDS_KEY);
    if (!raw) return { bestCoords: 0, bestHanging: 0 };
    const p = JSON.parse(raw) as Partial<VisionRecords>;
    return {
      bestCoords: Math.max(0, Number(p.bestCoords) || 0),
      bestHanging: Math.max(0, Number(p.bestHanging) || 0),
    };
  } catch {
    return { bestCoords: 0, bestHanging: 0 };
  }
}

export function saveVisionRecord(mode: 'coords' | 'hanging', score: number): VisionRecords {
  const cur = loadVisionRecords();
  const next: VisionRecords = {
    bestCoords: mode === 'coords' ? Math.max(cur.bestCoords, score) : cur.bestCoords,
    bestHanging: mode === 'hanging' ? Math.max(cur.bestHanging, score) : cur.bestHanging,
  };
  localStorage.setItem(VISION_RECORDS_KEY, JSON.stringify(next));
  return next;
}

export interface HangingVisionSpot {
  id: string;
  fen: string;
  viewerColor: Color;
  /** Target square of the undefended enemy piece that can be captured for free */
  targetSquare: string;
  prompt: string;
  note: string;
}

export const HANGING_RADAR_PUZZLES: ReadonlyArray<HangingVisionSpot> = [
  {
    id: 'hr-1',
    fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 4',
    viewerColor: 'w',
    targetSquare: 'e5',
    prompt: 'Clique na casa atacada pelo seu Cavalo de f3!',
    note: 'f3 ataca e5 diretamente!',
  },
  {
    id: 'hr-2',
    fen: 'r1b1k2r/pppp1ppp/2n2n2/2b1p1q1/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 2 6',
    viewerColor: 'w',
    targetSquare: 'g5',
    prompt: 'Clique na Dama preta que ficou pendurada!',
    note: 'Tanto o Bispo de c1 quanto o Cavalo de f3 capturam a Dama solta em g5!',
  },
  {
    id: 'hr-3',
    fen: 'r2qk2r/ppp2ppp/2n5/3p4/1b1Pn1b1/2N2N2/PPP1BPPP/R1BQK2R w KQkq - 2 8',
    viewerColor: 'w',
    targetSquare: 'b4',
    prompt: 'Qual Bispo preto ficou sem defesa na ala da Dama?',
    note: 'O Bispo em b4 está solto (só cuidado que a Dama branca ainda não ataca b4; mas aqui o alvo é identificar a peça SEM DEFESA!).',
  },
  {
    id: 'hr-4',
    fen: 'r1bq1rk1/ppp2ppp/2n2n2/3p4/1b1P4/2NBPN2/PPP2PPP/R1BQK2R b KQ - 0 7',
    viewerColor: 'b',
    targetSquare: 'c3',
    prompt: 'Clique na peça branca que o Bispo de b4 cravou e ataca!',
    note: 'O Cavalo em c3 está cravado contra o Rei de e1!',
  },
  {
    id: 'hr-5',
    fen: '4k3/ppp2ppp/8/3r4/8/2B5/PPP2PPP/4R1K1 w - - 0 1',
    viewerColor: 'w',
    targetSquare: 'd5',
    prompt: 'Qual peça preta está solta no meio do tabuleiro?',
    note: 'A Torre preta em d5 não tem nenhum defensor!',
  },
  {
    id: 'hr-6',
    fen: 'r3k2r/ppp2ppp/2n5/3q4/3P4/2N2N2/PPP2PPP/R2QKB1R w KQkq - 0 1',
    viewerColor: 'w',
    targetSquare: 'd5',
    prompt: 'Clique na peça preta valiosa que o seu Cavalo em c3 pode capturar grátis!',
    note: 'Nxd5 captura a Dama preta solta em d5!',
  },
  {
    id: 'hr-7',
    fen: '6k1/5ppp/8/2b5/8/5N2/5PPP/2R3K1 w - - 0 1',
    viewerColor: 'w',
    targetSquare: 'c5',
    prompt: 'Qual peça preta está na mira da sua Torre em c1?',
    note: 'Rxc5 ganha o Bispo solto de graça!',
  },
  {
    id: 'hr-8',
    fen: 'r1bq1rk1/pppp1ppp/2n2n2/4p3/1bB1P3/3P1N2/PPP2PPP/RNBQ1RK1 b - - 0 5',
    viewerColor: 'b',
    targetSquare: 'c4',
    prompt: 'Qual peça branca está desprotegida na 4ª fileira?',
    note: 'O Bispo branco em c4 não tem nenhuma peça defendendo ele!',
  },
  {
    id: 'hr-9',
    fen: '3qk2r/ppp2ppp/2n2n2/4N3/2B5/8/PPPP1PPP/RNBQK2R w KQk - 0 1',
    viewerColor: 'w',
    targetSquare: 'f7',
    prompt: 'Clique na casa fraca que está atacada duas vezes (Bispo + Cavalo)!',
    note: 'f7 é atacada por Bc4 e Ne5 ao mesmo tempo — garfo de Dama e Torre!',
  },
  {
    id: 'hr-10',
    fen: '4r1k1/5ppp/8/8/3n4/5Q2/5PPP/6K1 w - - 0 1',
    viewerColor: 'w',
    targetSquare: 'd4',
    prompt: 'Clique na peça preta solta atacada pela sua Dama (cuidado com Re1#)?',
    note: 'O Cavalo em d4 está solto e atacado por Qf3 (mas atenção à 1ª fileira)!',
  },
  {
    id: 'hr-11',
    fen: 'r4rk1/ppp2ppp/8/4n3/8/3B4/PPP2PPP/R3R1K1 w - - 0 1',
    viewerColor: 'w',
    targetSquare: 'e5',
    prompt: 'Qual peça preta está totalmente solta na coluna aberta?',
    note: 'O Cavalo em e5 não tem defensor — Rxe5 ganha peça limpa!',
  },
  {
    id: 'hr-12',
    fen: '2r3k1/5ppp/4p3/8/1b6/2N5/1PP2PPP/3Q2K1 w - - 0 1',
    viewerColor: 'w',
    targetSquare: 'b4',
    prompt: 'Qual peça preta está solta na ala da Dama?',
    note: 'O Bispo em b4 não tem nenhuma peça defendendo ele!',
  },
];
