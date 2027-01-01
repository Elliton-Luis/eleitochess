import { Chess, type Square } from 'chess.js';
import type { Color, GameEndReason, PieceOnSquare, PieceSymbol } from './types.js';

export interface LegalTarget {
  to: string;
  isCapture: boolean;
  isPromotion: boolean;
}

export interface AppliedMove {
  from: string;
  to: string;
  san: string;
  color: Color;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  fenAfter: string;
  inCheck: boolean;
  gameEnd: { winner: Color | 'draw'; reason: GameEndReason } | null;
}

export function getBoardPieces(fen: string): PieceOnSquare[] {
  const chess = new Chess(fen);
  const pieces: PieceOnSquare[] = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell) {
        pieces.push({
          square: cell.square,
          type: cell.type as PieceSymbol,
          color: cell.color as Color,
        });
      }
    }
  }
  return pieces;
}

export function getTurnFromFen(fen: string): Color {
  const chess = new Chess(fen);
  return chess.turn() as Color;
}

export function getKingSquareInCheck(fen: string): string | null {
  const chess = new Chess(fen);
  if (!chess.inCheck()) return null;
  const turn = chess.turn();
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.type === 'k' && cell.color === turn) {
        return cell.square;
      }
    }
  }
  return null;
}

export function getLegalTargetsFromSquare(fen: string, fromSquare: string): LegalTarget[] {
  try {
    const chess = new Chess(fen);
    const verbose = chess.moves({ square: fromSquare as Square, verbose: true });
    const dedup = new Map<string, LegalTarget>();
    for (const m of verbose) {
      const existing = dedup.get(m.to);
      dedup.set(m.to, {
        to: m.to,
        isCapture: Boolean(m.captured) || Boolean(existing?.isCapture),
        isPromotion: Boolean(m.promotion) || Boolean(existing?.isPromotion),
      });
    }
    return Array.from(dedup.values());
  } catch {
    return [];
  }
}

export function isPromotionMove(fen: string, from: string, to: string): boolean {
  const targets = getLegalTargetsFromSquare(fen, from);
  return targets.some((t) => t.to === to && t.isPromotion);
}

export function evaluateGameEnd(
  chess: Chess
): { winner: Color | 'draw'; reason: GameEndReason } | null {
  if (chess.isCheckmate()) {
    const winner: Color = chess.turn() === 'w' ? 'b' : 'w';
    return { winner, reason: 'checkmate' };
  }
  if (chess.isStalemate()) {
    return { winner: 'draw', reason: 'stalemate' };
  }
  if (chess.isThreefoldRepetition()) {
    return { winner: 'draw', reason: 'threefold' };
  }
  if (chess.isInsufficientMaterial()) {
    return { winner: 'draw', reason: 'insufficient' };
  }
  if (chess.isDrawByFiftyMoves()) {
    return { winner: 'draw', reason: 'fifty-move' };
  }
  if (chess.isDraw()) {
    return { winner: 'draw', reason: 'stalemate' };
  }
  return null;
}

export interface MaterialBalance {
  /** Pieces captured BY white (i.e. missing black pieces compared to startFen) */
  capturedByWhite: PieceSymbol[];
  /** Pieces captured BY black (i.e. missing white pieces compared to startFen) */
  capturedByBlack: PieceSymbol[];
  /** Positive means White is ahead in material; negative means Black is ahead */
  materialDiff: number;
}

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const CAPTURE_SORT_ORDER: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];

export function computeMaterialBalance(fen: string, startFen?: string): MaterialBalance {
  const current = getBoardPieces(fen);
  const base = startFen
    ? getBoardPieces(startFen)
    : getBoardPieces('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');

  const countMap = (list: PieceOnSquare[], color: Color) => {
    const counts: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
    for (const p of list) {
      if (p.color === color) counts[p.type]++;
    }
    return counts;
  };

  const curW = countMap(current, 'w');
  const curB = countMap(current, 'b');
  const baseW = countMap(base, 'w');
  const baseB = countMap(base, 'b');

  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];

  for (const sym of CAPTURE_SORT_ORDER) {
    const missingB = Math.max(0, baseB[sym] - curB[sym]);
    for (let i = 0; i < missingB; i++) capturedByWhite.push(sym);

    const missingW = Math.max(0, baseW[sym] - curW[sym]);
    for (let i = 0; i < missingW; i++) capturedByBlack.push(sym);
  }

  let wScore = 0;
  let bScore = 0;
  for (const sym of CAPTURE_SORT_ORDER) {
    wScore += curW[sym] * PIECE_VALUES[sym];
    bScore += curB[sym] * PIECE_VALUES[sym];
  }

  return {
    capturedByWhite,
    capturedByBlack,
    materialDiff: wScore - bScore,
  };
}

/**
 * Strictly validates and executes a move against official chess rules (including custom FENs).
 * Returns null if the move is illegal.
 */
export function tryApplyMove(
  fen: string,
  from: string,
  to: string,
  promotion?: Exclude<PieceSymbol, 'p' | 'k'>
): AppliedMove | null {
  try {
    const chess = new Chess(fen);
    const needsPromo = isPromotionMove(fen, from, to);
    const move = chess.move({
      from: from as Square,
      to: to as Square,
      promotion: needsPromo ? (promotion ?? 'q') : undefined,
    });
    if (!move) return null;

    return {
      from: move.from,
      to: move.to,
      san: move.san,
      color: move.color as Color,
      piece: move.piece as PieceSymbol,
      captured: move.captured as PieceSymbol | undefined,
      promotion: move.promotion as PieceSymbol | undefined,
      fenAfter: chess.fen(),
      inCheck: chess.inCheck(),
      gameEnd: evaluateGameEnd(chess),
    };
  } catch {
    return null;
  }
}

/**
 * Replays SAN tokens from the classic starting position up to `stopAtPly` (inclusive 0-based index)
 * and returns the resulting FEN and side-to-move. Used for Lichess Daily Puzzle reconstruction.
 */
export function replaySanMovesToFen(
  sanTokens: readonly string[],
  stopAtPly: number
): { fen: string; turn: Color } | null {
  try {
    const chess = new Chess();
    const limit = Math.min(stopAtPly, sanTokens.length - 1);
    for (let i = 0; i <= limit; i++) {
      const m = chess.move(sanTokens[i]);
      if (!m) return null;
    }
    return { fen: chess.fen(), turn: chess.turn() as Color };
  } catch {
    return null;
  }
}
