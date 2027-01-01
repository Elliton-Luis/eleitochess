import { Chess, validateFen } from 'chess.js';
import type { GameModeId, GameModePreset } from './types.js';

export const CLASSIC_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const HORDE_FEN =
  'rnbqkbnr/pppppppp/8/1PP2PP1/PPPPPPPP/PPPPPPPP/PPPPPPPP/4K3 w kq - 0 1';

export const KOTH_CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5']);

/**
 * Generates a valid official Chess960 (Fischer Random) starting FEN:
 * - Bishops on opposite-colored squares
 * - King strictly between the two Rooks
 * - Symmetric White & Black back ranks
 */
export function generateChess960Fen(rng: () => number = Math.random): string {
  const rank: Array<string | null> = Array(8).fill(null);

  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length) % arr.length];

  // 1. Place dark-square bishop (indices 0,2,4,6) and light-square bishop (1,3,5,7)
  rank[pick([0, 2, 4, 6])] = 'b';
  rank[pick([1, 3, 5, 7])] = 'b';

  // 2. Place Queen on one of the 6 remaining squares
  const empty1 = rank.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  rank[pick(empty1)] = 'q';

  // 3. Place 2 Knights on 2 of the 5 remaining squares
  const empty2 = rank.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  const n1 = pick(empty2);
  rank[n1] = 'n';
  const empty3 = empty2.filter((i) => i !== n1);
  rank[pick(empty3)] = 'n';

  // 4. Remaining 3 squares MUST be R - K - R in order
  const empty4 = rank.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  rank[empty4[0]] = 'r';
  rank[empty4[1]] = 'k';
  rank[empty4[2]] = 'r';

  const blackBack = rank.join('');
  const whiteBack = blackBack.toUpperCase();
  const standardCastling =
    blackBack[4] === 'k' && blackBack[0] === 'r' && blackBack[7] === 'r' ? 'KQkq' : '-';
  return `${blackBack}/pppppppp/8/8/8/8/PPPPPPPP/${whiteBack} w ${standardCastling} - 0 1`;
}

export const GAME_MODES: readonly GameModePreset[] = [
  {
    id: 'classic',
    name: 'Clássico',
    shortLabel: 'Clássico',
    description: 'Xadrez oficial com todas as regras FIDE (roque, en passant, tripla repetição).',
    fen: CLASSIC_FEN,
  },
  {
    id: 'chess960',
    name: 'Chess960 (Aleatório)',
    shortLabel: 'Chess960',
    description: 'Peças da 1ª fileira sorteadas aleatoriamente (Fischer Random). Zero decoreba!',
    fen: CLASSIC_FEN,
  },
  {
    id: 'king-of-the-hill',
    name: 'Rei da Colina',
    shortLabel: 'Rei da Colina',
    description: 'Além do xeque-mate, quem levar o próprio Rei ao centro (d4, e4, d5 ou e5) vence!',
    fen: CLASSIC_FEN,
  },
  {
    id: 'fog-of-war',
    name: '🌫️ Xadrez Neblina (Fog of War)',
    shortLabel: 'Neblina',
    description:
      'Você só enxerga suas peças e as casas que elas alcançam — o resto do tabuleiro fica oculto na névoa!',
    fen: CLASSIC_FEN,
  },
  {
    id: 'horde',
    name: 'Horda de Peões',
    shortLabel: 'Horda',
    description: 'Brancas com 28 peões avançando em massa contra o exército completo das Pretas.',
    fen: HORDE_FEN,
  },
  {
    id: 'all-queens',
    name: 'Só Rainhas',
    shortLabel: 'Só Rainhas',
    description: 'Caos absoluto: todo o exército (menos os reis) virou Dama.',
    fen: 'qqqqkqqq/qqqqqqqq/8/8/8/8/QQQQQQQQ/QQQQKQQQ w - - 0 1',
  },
  {
    id: 'all-pawns',
    name: 'Tudo Peão',
    shortLabel: 'Tudo Peão',
    description: '16 peões pra cada lado protegendo o Rei. Corrida de promoção!',
    fen: '4k3/pppppppp/pppppppp/8/8/PPPPPPPP/PPPPPPPP/4K3 w - - 0 1',
  },
  {
    id: 'knights-chaos',
    name: 'Cavalaria Pesada',
    shortLabel: 'Cavalaria',
    description: '7 cavalos por lado + peões. Prepare as setas em L.',
    fen: 'nnnnknnn/pppppppp/8/8/8/8/PPPPPPPP/NNNNKNNN w - - 0 1',
  },
] as const;

export function getModePreset(modeId: GameModeId): GameModePreset {
  const found = GAME_MODES.find((m) => m.id === modeId);
  return found ?? GAME_MODES[0];
}

export function resolveStartFenForMode(modeId: GameModeId, customFen?: string): string {
  if (modeId === 'chess960') return generateChess960Fen();
  if (modeId === 'custom' && customFen) return customFen;
  return getModePreset(modeId).fen;
}

export interface FenValidationResult {
  valid: boolean;
  normalizedFen?: string;
  error?: string;
  /** Non-blocking red warning when the side-to-move's King starts in check */
  warning?: string;
  kingInCheckSquare?: string | null;
}

export function validateCustomFen(rawFen: string): FenValidationResult {
  const trimmed = rawFen.trim();
  if (!trimmed) {
    return { valid: false, error: 'FEN vazia.' };
  }

  const check = validateFen(trimmed);
  if (!check.ok) {
    return { valid: false, error: check.error || 'FEN inválida.' };
  }

  try {
    const chess = new Chess(trimmed);
    const board = chess.board();
    let whiteKings = 0;
    let blackKings = 0;
    let whiteKingSq: string | null = null;
    let blackKingSq: string | null = null;
    for (const row of board) {
      for (const cell of row) {
        if (cell?.type === 'k') {
          if (cell.color === 'w') {
            whiteKings++;
            whiteKingSq = cell.square;
          } else {
            blackKings++;
            blackKingSq = cell.square;
          }
        }
      }
    }
    if (whiteKings !== 1 || blackKings !== 1 || !whiteKingSq || !blackKingSq) {
      return {
        valid: false,
        error: 'A posição precisa ter exatamente 1 Rei branco e 1 Rei preto.',
      };
    }

    // Analysis 1: If the OPPONENT's king is already in check on the mover's turn, it is ILLEGAL!
    const mover = chess.turn();
    const opponent = mover === 'w' ? 'b' : 'w';
    const opponentKingSq = opponent === 'w' ? whiteKingSq : blackKingSq;
    if (chess.isAttacked(opponentKingSq as Parameters<Chess['isAttacked']>[0], mover)) {
      return {
        valid: false,
        error: `Posição ilegal: o Rei ${opponent === 'w' ? 'branco' : 'preto'} já está em xeque na vez das ${mover === 'w' ? 'Brancas' : 'Pretas'} (seria capturado no 1º lance).`,
        kingInCheckSquare: opponentKingSq,
      };
    }

    if (chess.isGameOver()) {
      return { valid: false, error: 'Essa posição inicial já começa em fim de jogo (mate, afogamento ou material insuficiente).' };
    }

    // Analysis 2: If the side-to-move's King starts in check, allow it ONLY with a clear red warning!
    const moverKingSq = mover === 'w' ? whiteKingSq : blackKingSq;
    if (chess.inCheck()) {
      return {
        valid: true,
        normalizedFen: chess.fen(),
        warning: `ATENÇÃO: O Rei das ${mover === 'w' ? 'Brancas' : 'Pretas'} (quem começa jogando) já inicia em XEQUE!`,
        kingInCheckSquare: moverKingSq,
      };
    }

    return { valid: true, normalizedFen: chess.fen(), kingInCheckSquare: null };
  } catch {
    return { valid: false, error: 'Não foi possível carregar essa posição FEN.' };
  }
}
