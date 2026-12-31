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
