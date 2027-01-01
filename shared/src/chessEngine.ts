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

/**
 * Computes all visible squares for `viewerColor` in Fog of War (Dark Chess):
 * - Every square occupied by viewer's own pieces
 * - Every square reachable/attacked by viewer's own pieces (rays stop inclusively at the first blocking piece)
 * - Pawns reveal 1 square ahead (+ 2nd square ahead from starting rank if 1st is empty) + diagonal capture squares
 */
export function computeFogVisibleSquares(fen: string, viewerColor: Color): Set<string> {
  const visible = new Set<string>();
  const files = 'abcdefgh';
  const toSq = (f: number, r: number) => `${files[f]}${r + 1}`;
  const inBounds = (f: number, r: number) => f >= 0 && f < 8 && r >= 0 && r < 8;

  const board = new Map<string, PieceOnSquare>();
  for (const p of getBoardPieces(fen)) {
    board.set(p.square, p);
  }

  const addRay = (sf: number, sr: number, df: number, dr: number) => {
    let f = sf + df;
    let r = sr + dr;
    while (inBounds(f, r)) {
      const sq = toSq(f, r);
      visible.add(sq);
      if (board.has(sq)) break;
      f += df;
      r += dr;
    }
  };

  for (const piece of board.values()) {
    if (piece.color !== viewerColor) continue;
    const f = files.indexOf(piece.square[0]);
    const r = Number(piece.square[1]) - 1;
    if (!inBounds(f, r)) continue;
    visible.add(piece.square);

    switch (piece.type) {
      case 'p': {
        const dir = viewerColor === 'w' ? 1 : -1;
        const startRank = viewerColor === 'w' ? 1 : 6;
        if (inBounds(f, r + dir)) {
          const front1 = toSq(f, r + dir);
          visible.add(front1);
          if (r === startRank && !board.has(front1) && inBounds(f, r + dir * 2)) {
            visible.add(toSq(f, r + dir * 2));
          }
        }
        if (inBounds(f - 1, r + dir)) visible.add(toSq(f - 1, r + dir));
        if (inBounds(f + 1, r + dir)) visible.add(toSq(f + 1, r + dir));
        break;
      }
      case 'n': {
        const jumps = [
          [-2, -1], [-2, 1], [-1, -2], [-1, 2],
          [1, -2], [1, 2], [2, -1], [2, 1],
        ];
        for (const [df, dr] of jumps) {
          if (inBounds(f + df, r + dr)) visible.add(toSq(f + df, r + dr));
        }
        break;
      }
      case 'b': {
        addRay(f, r, -1, -1);
        addRay(f, r, -1, 1);
        addRay(f, r, 1, -1);
        addRay(f, r, 1, 1);
        break;
      }
      case 'r': {
        addRay(f, r, -1, 0);
        addRay(f, r, 1, 0);
        addRay(f, r, 0, -1);
        addRay(f, r, 0, 1);
        break;
      }
      case 'q': {
        for (const df of [-1, 0, 1]) {
          for (const dr of [-1, 0, 1]) {
            if (df !== 0 || dr !== 0) addRay(f, r, df, dr);
          }
        }
        break;
      }
      case 'k': {
        for (const df of [-1, 0, 1]) {
          for (const dr of [-1, 0, 1]) {
            if ((df !== 0 || dr !== 0) && inBounds(f + df, r + dr)) {
              visible.add(toSq(f + df, r + dr));
            }
          }
        }
        break;
      }
    }
  }

  return visible;
}

/**
 * Validates a FEN + sequence of UCI or SAN moves against official chess.js rules.
 * Used to strictly verify AI-generated Puzzle Packs & Opening Lessons before importing!
 */
export function validateMoveSequenceFromFen(
  fen: string,
  moves: readonly string[]
): { ok: true; normalizedUcis: string[]; turn: Color; endsInMate: boolean } | { ok: false; error: string } {
  try {
    const chess = new Chess(fen);
    const turn = chess.turn() as Color;
    const normalizedUcis: string[] = [];
    for (let i = 0; i < moves.length; i++) {
      const raw = String(moves[i] ?? '').trim();
      if (!raw) return { ok: false, error: `Lance #${i + 1} está vazio.` };
      let applied = null;
      if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(raw)) {
        applied = chess.move({
          from: raw.slice(0, 2).toLowerCase() as Square,
          to: raw.slice(2, 4).toLowerCase() as Square,
          promotion: (raw[4]?.toLowerCase() as Exclude<PieceSymbol, 'p' | 'k'> | undefined) ?? 'q',
        });
      } else {
        applied = chess.move(raw);
      }
      if (!applied) {
        return { ok: false, error: `Lance #${i + 1} ("${raw}") é ilegal nesta posição.` };
      }
      normalizedUcis.push(`${applied.from}${applied.to}${applied.promotion ?? ''}`);
    }
    return { ok: true, normalizedUcis, turn, endsInMate: chess.isCheckmate() };
  } catch {
    return { ok: false, error: 'Posição FEN inválida.' };
  }
}
