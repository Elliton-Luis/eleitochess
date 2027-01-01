import { describe, expect, it } from 'vitest';
import {
  buildGhostBoardPieces,
  CLASSIC_FEN,
  consumeNextPremove,
  enqueuePremove,
  getPremoveTargetsFromSquare,
  MAX_PREMOVES,
  truncatePremovesFrom,
  tryApplyMove,
  undoLastPremove,
  type PremoveItem,
} from '../src/index.js';

describe('premoveQueue', () => {
  it('enqueues up to MAX_PREMOVES (10) chained premoves and rejects the 11th', () => {
    // Open board with white rook on a1 so it can zigzag 11 times
    const fen = '4k3/8/8/8/8/8/8/R3K3 b - - 0 1';
    let queue: PremoveItem[] = [];
    const path = ['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'b7', 'c7', 'd7', 'e7', 'f7'];
    let from = 'a1';

    for (let i = 0; i < MAX_PREMOVES; i++) {
      const to = path[i];
      const res = enqueuePremove(queue, fen, 'w', { from, to });
      expect(res.accepted, `Premove #${i + 1} (${from}->${to}) should be accepted`).toBe(true);
      queue = res.queue;
      from = to;
    }

    expect(queue).toHaveLength(MAX_PREMOVES);

    // 11th premove must be blocked
    const eleventh = enqueuePremove(queue, fen, 'w', { from, to: path[10] });
    expect(eleventh.accepted).toBe(false);
    expect(eleventh.queue).toHaveLength(MAX_PREMOVES);
  });

  it('builds an accurate ghost board across multiple moves of the same piece including promotion', () => {
    const fen = '4k3/8/P7/8/8/8/8/4K3 b - - 0 1';
    let queue: PremoveItem[] = [];
    queue = enqueuePremove(queue, fen, 'w', { from: 'a6', to: 'a7' }).queue;
    queue = enqueuePremove(queue, fen, 'w', { from: 'a7', to: 'a8', promotion: 'q' }).queue;
    // Now the promoted ghost queen on a8 can move to h8
    const res3 = enqueuePremove(queue, fen, 'w', { from: 'a8', to: 'h8' });
    expect(res3.accepted).toBe(true);
    queue = res3.queue;

    const ghost = buildGhostBoardPieces(fen, 'w', queue);
    expect(ghost.find((p) => p.square === 'a6')).toBeUndefined();
    expect(ghost.find((p) => p.square === 'h8')).toEqual({
      square: 'h8',
      color: 'w',
      type: 'q',
    });

    // Targets from h8 on ghost board include queen moves
    const targets = getPremoveTargetsFromSquare(fen, 'w', queue, 'h8');
    expect(targets).toContain('h1');
    expect(targets).toContain('a1');
  });

  it('executes legal queued premoves sequentially', () => {
    // 1. e4 (now black to move); White pre-moves Nf3 then Bc4
    const afterE4 = tryApplyMove(CLASSIC_FEN, 'e2', 'e4')!.fenAfter;
    let queue: PremoveItem[] = [];
    queue = enqueuePremove(queue, afterE4, 'w', { from: 'g1', to: 'f3' }).queue;
    queue = enqueuePremove(queue, afterE4, 'w', { from: 'f1', to: 'c4' }).queue;

    // Black plays e5
    const afterE5 = tryApplyMove(afterE4, 'e7', 'e5')!.fenAfter;
    const step1 = consumeNextPremove(queue, afterE5, 'w');
    expect(step1.cancelled).toBe(false);
    expect(step1.nextMove).toEqual({ from: 'g1', to: 'f3', promotion: undefined });
    expect(step1.remainingQueue).toHaveLength(1);

    // Apply Nf3 then Black plays Nc6
    const afterNf3 = tryApplyMove(afterE5, 'g1', 'f3')!.fenAfter;
    const afterNc6 = tryApplyMove(afterNf3, 'b8', 'c6')!.fenAfter;

    const step2 = consumeNextPremove(step1.remainingQueue, afterNc6, 'w');
    expect(step2.cancelled).toBe(false);
    expect(step2.nextMove).toEqual({ from: 'f1', to: 'c4', promotion: undefined });
    expect(step2.remainingQueue).toHaveLength(0);
  });

  it('cancels the ENTIRE queue immediately when the front premove becomes illegal (check or captured piece)', () => {
    // Scenario 1: King put in check -> non-blocking premove must cancel entire queue
    const fen = '4k2r/8/8/8/8/8/P7/4K3 b - - 0 1';
    let queue: PremoveItem[] = [];
    queue = enqueuePremove(queue, fen, 'w', { from: 'a2', to: 'a4' }).queue;
    queue = enqueuePremove(queue, fen, 'w', { from: 'a4', to: 'a5' }).queue;

    // Black rook gives check on e8? Wait: rook on h8 to h1 gives check on e1!
    const afterCheck = tryApplyMove(fen, 'h8', 'h1')!.fenAfter;
    const consumed = consumeNextPremove(queue, afterCheck, 'w');
    expect(consumed.cancelled).toBe(true);
    expect(consumed.nextMove).toBeNull();
    expect(consumed.remainingQueue).toEqual([]);

    // Scenario 2: Premoved piece gets captured
    const fen2 = '4k3/8/8/8/3q4/8/3N4/4K3 b - - 0 1';
    let queue2: PremoveItem[] = [];
    queue2 = enqueuePremove(queue2, fen2, 'w', { from: 'd2', to: 'f3' }).queue;
    queue2 = enqueuePremove(queue2, fen2, 'w', { from: 'f3', to: 'e5' }).queue;

    const afterCapture = tryApplyMove(fen2, 'd4', 'd2')!.fenAfter;
    const consumed2 = consumeNextPremove(queue2, afterCapture, 'w');
    expect(consumed2.cancelled).toBe(true);
    expect(consumed2.nextMove).toBeNull();
    expect(consumed2.remainingQueue).toEqual([]);
  });

  it('truncates premoves upwards when removing an earlier index (removing 1 removes 1..10) and supports undo', () => {
    const fen = '4k3/8/8/8/8/8/8/R3K3 b - - 0 1';
    let queue: PremoveItem[] = [];
    const path = ['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'b7', 'c7', 'd7', 'e7'];
    let from = 'a1';
    for (const to of path) {
      queue = enqueuePremove(queue, fen, 'w', { from, to }).queue;
      from = to;
    }
    expect(queue).toHaveLength(10);

    // Undo last premove (10') -> leaves 9
    const afterUndo = undoLastPremove(queue);
    expect(afterUndo).toHaveLength(9);
    expect(afterUndo[8].to).toBe('d7');

    // Truncate from index 3 (4') -> keeps 1', 2', 3' only
    const afterCut4 = truncatePremovesFrom(queue, 3);
    expect(afterCut4).toHaveLength(3);
    expect(afterCut4.map((p) => p.to)).toEqual(['a2', 'a3', 'a4']);

    // Truncate from index 0 (1') -> removes 1' through 10' completely!
    const afterCut1 = truncatePremovesFrom(queue, 0);
    expect(afterCut1).toHaveLength(0);
  });
});
