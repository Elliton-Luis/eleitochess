import { getBoardPieces, tryApplyMove } from './chessEngine.js';
import { squareToCoords } from './coordinates.js';
import type { Color, PieceOnSquare, PieceSymbol, PremoveItem } from './types.js';

export const MAX_PREMOVES = 10;

/**
 * Checks whether a piece of `type` and `color` can geometrically perform a move from `from` to `to`
 * as a premove (ignoring blocking pieces that might move away on the opponent's turn!).
 */
export function isPlausiblePremoveGeometry(
  pieceType: PieceSymbol,
  color: Color,
  from: string,
  to: string
): boolean {
  if (from === to) return false;
  const a = squareToCoords(from);
  const b = squareToCoords(to);
  const df = Math.abs(b.file - a.file);
  const dr = Math.abs(b.rank - a.rank);

  switch (pieceType) {
    case 'n':
      return (df === 1 && dr === 2) || (df === 2 && dr === 1);
    case 'b':
      return df === dr && df > 0;
    case 'r':
      return (df === 0 && dr > 0) || (dr === 0 && df > 0);
    case 'q':
      return df === dr || df === 0 || dr === 0;
    case 'k':
      // Normal 1-square king move OR castling (2 squares horizontally on home rank)
      if (df <= 1 && dr <= 1) return true;
      if (dr === 0 && df === 2 && a.file === 4 && (a.rank === 0 || a.rank === 7)) return true;
      return false;
    case 'p': {
      const forward = color === 'w' ? 1 : -1;
      const deltaRank = b.rank - a.rank;
      const homeRank = color === 'w' ? 1 : 6;
      // Push 1 square or diagonal capture 1 square
      if (deltaRank === forward && df <= 1) return true;
      // Initial double push
      if (df === 0 && a.rank === homeRank && deltaRank === forward * 2) return true;
      return false;
    }
  }
}

export function isPremovePromotion(pieceType: PieceSymbol, color: Color, to: string): boolean {
  if (pieceType !== 'p') return false;
  const { rank } = squareToCoords(to);
  return (color === 'w' && rank === 7) || (color === 'b' && rank === 0);
}

/**
 * Builds the "ghost" piece layout after applying the player's queued premoves locally,
 * so the player sees where their pieces will stand as they chain up to 10 premoves.
 */
export function buildGhostBoardPieces(
  fen: string,
  playerColor: Color,
  queue: readonly PremoveItem[]
): PieceOnSquare[] {
  const map = new Map<string, PieceOnSquare>();
  for (const p of getBoardPieces(fen)) {
    map.set(p.square, { ...p });
  }

  for (const pm of queue) {
    const moving = map.get(pm.from);
    if (!moving || moving.color !== playerColor) break;
    map.delete(pm.from);
    const promotedType: PieceSymbol = isPremovePromotion(moving.type, playerColor, pm.to)
      ? (pm.promotion ?? 'q')
      : moving.type;
    map.set(pm.to, {
      square: pm.to,
      color: playerColor,
      type: promotedType,
    });
  }

  return Array.from(map.values());
}

/**
 * Returns all plausible premove target squares for a player's piece at `fromSquare` on the ghost board.
 */
export function getPremoveTargetsFromSquare(
  fen: string,
  playerColor: Color,
  queue: readonly PremoveItem[],
  fromSquare: string
): string[] {
  if (queue.length >= MAX_PREMOVES) return [];
  const ghostPieces = buildGhostBoardPieces(fen, playerColor, queue);
  const piece = ghostPieces.find((p) => p.square === fromSquare && p.color === playerColor);
  if (!piece) return [];

  const targets: string[] = [];
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  for (let f = 0; f < 8; f++) {
    for (let r = 1; r <= 8; r++) {
      const sq = `${files[f]}${r}`;
      if (isPlausiblePremoveGeometry(piece.type, playerColor, fromSquare, sq)) {
        targets.push(sq);
      }
    }
  }
  return targets;
}

/**
 * Appends a premove to the queue if valid and under MAX_PREMOVES (10).
 */
export function enqueuePremove(
  queue: readonly PremoveItem[],
  fen: string,
  playerColor: Color,
  candidate: PremoveItem
): { queue: PremoveItem[]; accepted: boolean; reason?: string } {
  if (queue.length >= MAX_PREMOVES) {
    return {
      queue: [...queue],
      accepted: false,
      reason: `Limite máximo de ${MAX_PREMOVES} pre-moves atingido.`,
    };
  }

  const ghostPieces = buildGhostBoardPieces(fen, playerColor, queue);
  const piece = ghostPieces.find((p) => p.square === candidate.from && p.color === playerColor);
  if (!piece) {
    return { queue: [...queue], accepted: false, reason: 'Nenhuma peça sua nessa casa.' };
  }

  if (!isPlausiblePremoveGeometry(piece.type, playerColor, candidate.from, candidate.to)) {
    return { queue: [...queue], accepted: false, reason: 'Movimento impossível para essa peça.' };
  }

  const promotion = isPremovePromotion(piece.type, playerColor, candidate.to)
    ? (candidate.promotion ?? 'q')
    : undefined;

  return {
    accepted: true,
    queue: [...queue, { from: candidate.from, to: candidate.to, promotion }],
  };
}

/**
 * Removes the premove at `index` (0-based) AND every premove queued after it ("cortando para cima").
 * Example: removing index 0 (1') cancels 1'..10'.
 */
export function truncatePremovesFrom(
  queue: readonly PremoveItem[],
  index: number
): PremoveItem[] {
  if (index <= 0) return [];
  if (index >= queue.length) return [...queue];
  return queue.slice(0, index);
}

/**
 * Steps back 1 queued premove (removes only the latest premove).
 */
export function undoLastPremove(queue: readonly PremoveItem[]): PremoveItem[] {
  if (queue.length === 0) return [];
  return queue.slice(0, -1);
}

/**
 * When it becomes `playerColor`'s turn, pops the head of the queue and validates it
 * against strict chess rules on `currentFen`.
 * - If legal: returns the move to send + remaining queue.
 * - If illegal (e.g. king in check or piece captured): WIPES the entire queue to prevent blunders!
 */
export function consumeNextPremove(
  queue: readonly PremoveItem[],
  currentFen: string,
  playerColor: Color
): { nextMove: PremoveItem | null; remainingQueue: PremoveItem[]; cancelled: boolean } {
  if (queue.length === 0) {
    return { nextMove: null, remainingQueue: [], cancelled: false };
  }

  const [head, ...rest] = queue;
  const applied = tryApplyMove(currentFen, head.from, head.to, head.promotion);
  if (!applied || applied.color !== playerColor) {
    return { nextMove: null, remainingQueue: [], cancelled: true };
  }

  return {
    nextMove: head,
    remainingQueue: rest,
    cancelled: false,
  };
}
