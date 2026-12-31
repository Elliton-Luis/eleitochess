import { describe, expect, it } from 'vitest';
import {
  CLASSIC_FEN,
  computeMaterialBalance,
  createRoomState,
  formatRoomCodeDisplay,
  isValidRoomCode,
  normalizeRoomCode,
  ROOM_CODE_LENGTH,
  sitOnChair,
  timingSafeEqualStr,
  tryApplyMove,
  verifyRoomAccess,
} from '../src/index.js';

describe('roomCode, security, and material balance', () => {
  it('validates and normalizes 5-character room codes from raw codes or invite URLs', () => {
    expect(ROOM_CODE_LENGTH).toBe(5);
    expect(isValidRoomCode('k7m9p')).toBe(true);
    expect(isValidRoomCode('abc')).toBe(false);
    expect(isValidRoomCode('abcdef')).toBe(false);
    expect(isValidRoomCode('K7M9P')).toBe(false); // must be lowercase normalized

    expect(normalizeRoomCode('  K7M9P  ')).toBe('k7m9p');
    expect(normalizeRoomCode('https://eleitochess.app/m/K7M9P?foo=1')).toBe('k7m9p');
    expect(normalizeRoomCode('k7-m9-p-extra')).toBe('k7m9p');
    expect(formatRoomCodeDisplay('k7m9p')).toBe('K7M9P');
  });

  it('compares hashes in constant time and enforces optional room passwords', () => {
    expect(timingSafeEqualStr('abc123', 'abc123')).toBe(true);
    expect(timingSafeEqualStr('abc123', 'abc124')).toBe(false);
    expect(timingSafeEqualStr('abc', 'abcd')).toBe(false);

    const openRoom = createRoomState('k7m9p', 'Aberta', 1000, null);
    expect(verifyRoomAccess(openRoom, null, '')).toBe(true);

    const lockedRoom = createRoomState('k7m9p', 'Privada', 1000, 'hash-secret-42');
    expect(verifyRoomAccess(lockedRoom, null, '')).toBe(false);
    expect(verifyRoomAccess(lockedRoom, 'wrong-hash', '')).toBe(false);
    expect(verifyRoomAccess(lockedRoom, 'hash-secret-42', '')).toBe(true);

    // Seated player with valid tokenHash can reconnect without re-entering password
    sitOnChair(lockedRoom, 'c1', 'Elliton', 'seat-token-hash', 'w');
    expect(verifyRoomAccess(lockedRoom, null, 'seat-token-hash')).toBe(true);
  });

  it('computes captured pieces and material advantage accurately', () => {
    // 1. e4 d5 2. exd5 Qxd5 (White captured 1 black pawn, Black captured 1 white pawn -> diff 0)
    let fen = CLASSIC_FEN;
    fen = tryApplyMove(fen, 'e2', 'e4')!.fenAfter;
    fen = tryApplyMove(fen, 'd7', 'd5')!.fenAfter;
    fen = tryApplyMove(fen, 'e4', 'd5')!.fenAfter;
    const afterWhiteCap = computeMaterialBalance(fen);
    expect(afterWhiteCap.capturedByWhite).toEqual(['p']);
    expect(afterWhiteCap.capturedByBlack).toEqual([]);
    expect(afterWhiteCap.materialDiff).toBe(1);

    fen = tryApplyMove(fen, 'd8', 'd5')!.fenAfter;
    const afterEqual = computeMaterialBalance(fen);
    expect(afterEqual.capturedByWhite).toEqual(['p']);
    expect(afterEqual.capturedByBlack).toEqual(['p']);
    expect(afterEqual.materialDiff).toBe(0);
  });
});
