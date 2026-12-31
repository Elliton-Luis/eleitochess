import { describe, expect, it } from 'vitest';
import {
  CLASSIC_FEN,
  GAME_MODES,
  getBoardPieces,
  getKingSquareInCheck,
  getLegalTargetsFromSquare,
  isPromotionMove,
  tryApplyMove,
  validateCustomFen,
} from '../src/index.js';

describe('chessEngine', () => {
  it('allows legal moves and rejects illegal moves from starting position', () => {
    const ok = tryApplyMove(CLASSIC_FEN, 'e2', 'e4');
    expect(ok).not.toBeNull();
    expect(ok?.san).toBe('e4');
    expect(ok?.color).toBe('w');
    expect(ok?.piece).toBe('p');
    expect(ok?.gameEnd).toBeNull();

    // Illegal: pawn 3 squares forward
    expect(tryApplyMove(CLASSIC_FEN, 'e2', 'e5')).toBeNull();
    // Illegal: moving opponent piece on white's turn
    expect(tryApplyMove(CLASSIC_FEN, 'e7', 'e5')).toBeNull();
    // Illegal: rook jumping over pawn
    expect(tryApplyMove(CLASSIC_FEN, 'a1', 'a4')).toBeNull();
  });

  it('supports kingside and queenside castling and rejects castling through check', () => {
    const castleFen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
    const shortCastle = tryApplyMove(castleFen, 'e1', 'g1');
    expect(shortCastle?.san).toBe('O-O');
    const shortPieces = getBoardPieces(shortCastle!.fenAfter);
    expect(shortPieces.find((p) => p.square === 'g1')?.type).toBe('k');
    expect(shortPieces.find((p) => p.square === 'f1')?.type).toBe('r');

    const longCastle = tryApplyMove(castleFen, 'e1', 'c1');
    expect(longCastle?.san).toBe('O-O-O');
    const longPieces = getBoardPieces(longCastle!.fenAfter);
    expect(longPieces.find((p) => p.square === 'c1')?.type).toBe('k');
    expect(longPieces.find((p) => p.square === 'd1')?.type).toBe('r');

    // Black rook on f8 attacks f1 -> kingside castling is illegal
    const throughCheckFen = '4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1';
    expect(tryApplyMove(throughCheckFen, 'e1', 'g1')).toBeNull();
    // Queenside is still legal
    expect(tryApplyMove(throughCheckFen, 'e1', 'c1')?.san).toBe('O-O-O');
  });

  it('supports en passant capture', () => {
    const epFen = 'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3';
    const targets = getLegalTargetsFromSquare(epFen, 'e5');
    expect(targets.some((t) => t.to === 'f6' && t.isCapture)).toBe(true);

    const epMove = tryApplyMove(epFen, 'e5', 'f6');
    expect(epMove).not.toBeNull();
    expect(epMove?.captured).toBe('p');
    const pieces = getBoardPieces(epMove!.fenAfter);
    expect(pieces.find((p) => p.square === 'f5')).toBeUndefined();
    expect(pieces.find((p) => p.square === 'f6')?.color).toBe('w');
  });

  it('enforces absolute pins against the King', () => {
    // Black rook on e8 pins White knight on e2 to White king on e1
    const pinFen = '4r1k1/8/8/8/8/8/4N3/4K3 w - - 0 1';
    const knightTargets = getLegalTargetsFromSquare(pinFen, 'e2');
    expect(knightTargets).toHaveLength(0);
    expect(tryApplyMove(pinFen, 'e2', 'c3')).toBeNull();
    // Moving king out of the file is legal
    expect(tryApplyMove(pinFen, 'e1', 'd1')).not.toBeNull();
  });

  it('handles pawn promotions (default queen and explicit underpromotion)', () => {
    const promoFen = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1';
    expect(isPromotionMove(promoFen, 'a7', 'a8')).toBe(true);

    const defaultQueen = tryApplyMove(promoFen, 'a7', 'a8');
    expect(defaultQueen?.promotion).toBe('q');
    expect(defaultQueen?.san).toBe('a8=Q+');
    expect(defaultQueen?.inCheck).toBe(true);
    expect(getKingSquareInCheck(defaultQueen!.fenAfter)).toBe('e8');

    const knightPromo = tryApplyMove(promoFen, 'a7', 'a8', 'n');
    expect(knightPromo?.promotion).toBe('n');
    expect(knightPromo?.san).toBe('a8=N');
    expect(getBoardPieces(knightPromo!.fenAfter).find((p) => p.square === 'a8')?.type).toBe('n');
  });

  it('detects checkmate, stalemate, and insufficient material draws', () => {
    // Fool's mate: 1. f3 e5 2. g4 Qh4#
    let fen = CLASSIC_FEN;
    fen = tryApplyMove(fen, 'f2', 'f3')!.fenAfter;
    fen = tryApplyMove(fen, 'e7', 'e5')!.fenAfter;
    fen = tryApplyMove(fen, 'g2', 'g4')!.fenAfter;
    const mate = tryApplyMove(fen, 'd8', 'h4');
    expect(mate?.gameEnd).toEqual({ winner: 'b', reason: 'checkmate' });

    // Stalemate: Black king on h8, White queen on f7 and king on f6 -> Qg6? No, Qg7# is mate.
    // White K on f6, Q on g5, Black K on h8 -> Qg6 leaves h8 no legal moves and not in check!
    // Wait: Qg6 attacks g8, g7, h7. h8 is safe, g8/g7/h7 attacked -> stalemate!
    const stalemateFen = '7k/8/5K2/6Q1/8/8/8/8 w - - 0 1';
    const stale = tryApplyMove(stalemateFen, 'g5', 'g6');
    expect(stale?.gameEnd).toEqual({ winner: 'draw', reason: 'stalemate' });

    // Insufficient material: White captures the last pawn leaving K+B vs K
    const insuffFen = '4k3/4p3/8/8/8/8/4B3/4K3 w - - 0 1';
    // Move bishop to capture? Wait: e2 to e7 isn't diagonal. Put pawn on d3, bishop on e2.
    const insuffFen2 = '4k3/8/8/8/8/3p4/4B3/4K3 w - - 0 1';
    const insuff = tryApplyMove(insuffFen2, 'e2', 'd3');
    expect(insuff?.gameEnd).toEqual({ winner: 'draw', reason: 'insufficient' });
    expect(insuffFen).toBeTruthy();
  });

  it('validates and plays all special game modes (all-queens, all-pawns, knights-chaos)', () => {
    for (const mode of GAME_MODES) {
      const check = validateCustomFen(mode.fen);
      expect(check.valid, `Mode ${mode.id} should be valid: ${check.error}`).toBe(true);
      const pieces = getBoardPieces(mode.fen);
      expect(pieces.filter((p) => p.type === 'k')).toHaveLength(2);
    }

    const queensMode = GAME_MODES.find((m) => m.id === 'all-queens')!;
    expect(tryApplyMove(queensMode.fen, 'd2', 'd4')).not.toBeNull();

    const pawnsMode = GAME_MODES.find((m) => m.id === 'all-pawns')!;
    expect(tryApplyMove(pawnsMode.fen, 'e3', 'e4')).not.toBeNull();

    const knightsMode = GAME_MODES.find((m) => m.id === 'knights-chaos')!;
    expect(tryApplyMove(knightsMode.fen, 'a1', 'b3')).not.toBeNull();
  });

  it('rejects invalid FENs, missing kings, extra kings, and already-ended positions', () => {
    expect(validateCustomFen('').valid).toBe(false);
    expect(validateCustomFen('not a fen at all').valid).toBe(false);
    // Missing black king
    expect(validateCustomFen('8/8/8/8/8/8/8/4K3 w - - 0 1').valid).toBe(false);
    // Two white kings
    expect(validateCustomFen('4k3/8/8/8/8/8/8/3KK3 w - - 0 1').valid).toBe(false);
    // Already checkmate
    expect(
      validateCustomFen('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3').valid
    ).toBe(false);
    // Already insufficient material (K vs K)
    expect(validateCustomFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1').valid).toBe(false);
  });
});
