import { Chess, validateFen } from 'chess.js';
import type { GameModeId, GameModePreset } from './types.js';

export const CLASSIC_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const GAME_MODES: readonly GameModePreset[] = [
  {
    id: 'classic',
    name: 'Clássico',
    shortLabel: 'Clássico',
    description: 'Xadrez tradicional com todas as regras oficiais.',
    fen: CLASSIC_FEN,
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

export interface FenValidationResult {
  valid: boolean;
  normalizedFen?: string;
  error?: string;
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
    for (const row of board) {
      for (const cell of row) {
        if (cell?.type === 'k') {
          if (cell.color === 'w') whiteKings++;
          else blackKings++;
        }
      }
    }
    if (whiteKings !== 1 || blackKings !== 1) {
      return { valid: false, error: 'A posição precisa ter exatamente 1 Rei branco e 1 Rei preto.' };
    }
    if (chess.isGameOver()) {
      return { valid: false, error: 'Essa posição inicial já começa em fim de jogo.' };
    }
    return { valid: true, normalizedFen: chess.fen() };
  } catch {
    return { valid: false, error: 'Não foi possível carregar essa posição FEN.' };
  }
}
