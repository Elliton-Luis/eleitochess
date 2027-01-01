import { describe, expect, it } from 'vitest';
import {
  addOrReconnectClient,
  applyPlayerMove,
  CLASSIC_FEN,
  computeFogVisibleSquares,
  createRoomState,
  DEFAULT_TIME_CONTROL,
  generateChess960Fen,
  HORDE_FEN,
  offerOrAcceptTakeback,
  setSeatReady,
  sitOnChair,
  updateRoomConfig,
  validateCustomFen,
  validateMoveSequenceFromFen,
} from '../src/index.js';

describe('new modes, threefold repetition, takeback, and custom check validation', () => {
  it('defaults to 10 minutes with no increment (10 + 0)', () => {
    expect(DEFAULT_TIME_CONTROL).toEqual({
      initialMs: 600_000,
      incrementMs: 0,
      unlimited: false,
    });
  });

  it('generates valid official Chess960 positions (opposite bishops, king between rooks)', () => {
    for (let i = 0; i < 20; i++) {
      const fen = generateChess960Fen();
      const check = validateCustomFen(fen);
      expect(check.valid).toBe(true);

      const backRank = fen.split('/')[0];
      expect(backRank).toHaveLength(8);
      const b1 = backRank.indexOf('b');
      const b2 = backRank.lastIndexOf('b');
      expect((b1 + b2) % 2).toBe(1);

      const r1 = backRank.indexOf('r');
      const k = backRank.indexOf('k');
      const r2 = backRank.lastIndexOf('r');
      expect(r1).toBeLessThan(k);
      expect(k).toBeLessThan(r2);
    }
  });

  it('validates Horde mode starting position', () => {
    const check = validateCustomFen(HORDE_FEN);
    expect(check.valid).toBe(true);
  });

  it('wins immediately in King of the Hill when King steps on d4/e4/d5/e5', () => {
    const state = createRoomState('koth1', 'Colina', 1000);
    addOrReconnectClient(state, 'w', 'W', 'hw');
    addOrReconnectClient(state, 'b', 'B', 'hb');
    sitOnChair(state, 'w', 'W', 'hw', 'w');
    sitOnChair(state, 'b', 'B', 'hb', 'b');
    updateRoomConfig(state, 'w', { modeId: 'king-of-the-hill' });
    setSeatReady(state, 'w', true, 2000);
    setSeatReady(state, 'b', true, 2000);

    state.fen = '7k/8/8/8/8/4K3/8/8 w - - 0 1';
    const res = applyPlayerMove(state, 'w', 'e3', 'e4', undefined, 2500);
    expect(res.ok).toBe(true);
    expect(res.finished).toBe(true);
    expect(state.result?.winner).toBe('w');
    expect(state.result?.reason).toBe('king-of-the-hill');
  });

  it('automatically detects threefold repetition across move history', () => {
    const state = createRoomState('rep01', 'Repeticao', 1000);
    addOrReconnectClient(state, 'w', 'W', 'hw');
    addOrReconnectClient(state, 'b', 'B', 'hb');
    sitOnChair(state, 'w', 'W', 'hw', 'w');
    sitOnChair(state, 'b', 'B', 'hb', 'b');
    setSeatReady(state, 'w', true, 2000);
    setSeatReady(state, 'b', true, 2000);

    applyPlayerMove(state, 'w', 'g1', 'f3', undefined, 2100);
    applyPlayerMove(state, 'b', 'g8', 'f6', undefined, 2200);
    applyPlayerMove(state, 'w', 'f3', 'g1', undefined, 2300);
    applyPlayerMove(state, 'b', 'f6', 'g8', undefined, 2400);
    expect(state.status).toBe('playing');

    applyPlayerMove(state, 'w', 'g1', 'f3', undefined, 2500);
    applyPlayerMove(state, 'b', 'g8', 'f6', undefined, 2600);
    applyPlayerMove(state, 'w', 'f3', 'g1', undefined, 2700);
    const last = applyPlayerMove(state, 'b', 'f6', 'g8', undefined, 2800);
    expect(last.finished).toBe(true);
    expect(state.status).toBe('finished');
    expect(state.result?.winner).toBe('draw');
    expect(state.result?.reason).toBe('threefold');
  });

  it('supports friendly takeback with opponent confirmation', () => {
    const state = createRoomState('tkb01', 'Voltar', 1000);
    addOrReconnectClient(state, 'w', 'W', 'hw');
    addOrReconnectClient(state, 'b', 'B', 'hb');
    sitOnChair(state, 'w', 'W', 'hw', 'w');
    sitOnChair(state, 'b', 'B', 'hb', 'b');
    setSeatReady(state, 'w', true, 2000);
    setSeatReady(state, 'b', true, 2000);

    expect(offerOrAcceptTakeback(state, 'w', 2050).ok).toBe(false);

    applyPlayerMove(state, 'w', 'e2', 'e4', undefined, 2100);
    expect(state.moves).toHaveLength(1);
    expect(state.turn).toBe('b');

    expect(offerOrAcceptTakeback(state, 'w', 2200)).toEqual({ ok: true, accepted: false });
    expect(state.takebackOfferBy).toBe('w');

    expect(offerOrAcceptTakeback(state, 'b', 2300)).toEqual({ ok: true, accepted: true });
    expect(state.moves).toHaveLength(0);
    expect(state.turn).toBe('w');
    expect(state.fen).toBe(state.config.startFen);
    expect(state.takebackOfferBy).toBeNull();
  });

  it('rejects custom FEN when opponent king starts in check, and warns when mover king starts in check', () => {
    // White to move, Black king on e8 attacked by White rook on e1 -> ILLEGAL!
    const illegalOppCheck = validateCustomFen('4k3/8/8/8/8/8/8/4R1K1 w - - 0 1');
    expect(illegalOppCheck.valid).toBe(false);
    expect(illegalOppCheck.error).toBeTruthy();

    // Black to move, Black king on e8 attacked by White rook on e1 -> VALID with RED warning!
    const moverInCheck = validateCustomFen('4k3/8/8/8/8/8/8/4R1K1 b - - 0 1');
    expect(moverInCheck.valid).toBe(true);
    expect(moverInCheck.warning).toContain('XEQUE');
    expect(moverInCheck.kingInCheckSquare).toBe('e8');

    // K + N + P minimal duel preset -> VALID without warning!
    const minimalDuel = validateCustomFen('3nk3/4p3/8/8/8/8/4P3/3NK3 w - - 0 1');
    expect(minimalDuel.valid).toBe(true);
    expect(minimalDuel.warning).toBeUndefined();
  });

  it('computes accurate Fog of War visibility for White and Black', () => {
    const whiteVis = computeFogVisibleSquares(CLASSIC_FEN, 'w');
    // White sees ranks 1..4 on starting position, but NOT Black pieces on ranks 7..8
    expect(whiteVis.has('e1')).toBe(true);
    expect(whiteVis.has('e4')).toBe(true);
    expect(whiteVis.has('f3')).toBe(true);
    expect(whiteVis.has('e7')).toBe(false);
    expect(whiteVis.has('e8')).toBe(false);

    const blackVis = computeFogVisibleSquares(CLASSIC_FEN, 'b');
    expect(blackVis.has('e8')).toBe(true);
    expect(blackVis.has('e5')).toBe(true);
    expect(blackVis.has('e1')).toBe(false);
  });

  it('strictly validates AI puzzle & opening move sequences via chess.js', () => {
    const good = validateMoveSequenceFromFen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', ['Rd8#']);
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect(good.normalizedUcis).toEqual(['d1d8']);
      expect(good.endsInMate).toBe(true);
    }

    const bad = validateMoveSequenceFromFen(CLASSIC_FEN, ['e2e5']);
    expect(bad.ok).toBe(false);
  });
});
