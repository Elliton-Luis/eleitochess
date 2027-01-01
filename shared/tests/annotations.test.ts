import { describe, expect, it } from 'vitest';
import {
  clearAllAnnotations,
  clearTemporaryAnnotations,
  computeArrowGeometry,
  createEmptyAnnotations,
  handleArrowDraw,
  handleMarkerClick,
  lockPendingArrow,
  toggleArrowLockById,
  TRIPLE_CLICK_WINDOW_MS,
  truncateArrowsFromId,
  truncateArrowsFromIndex,
  undoLastAnnotation,
  undoLastArrow,
  type BoardOrientation,
} from '../src/index.js';

describe('annotations', () => {
  it('locks a square marker on 3 right-clicks within 2000ms', () => {
    let state = createEmptyAnnotations();
    const r1 = handleMarkerClick(state, 'e4', 'red', 1000);
    expect(r1.lockedNow).toBe(false);
    expect(r1.state.markers).toEqual([{ square: 'e4', color: 'red', locked: false }]);

    const r2 = handleMarkerClick(r1.state, 'e4', 'red', 1500);
    expect(r2.lockedNow).toBe(false);
    expect(r2.state.markers).toEqual([]);

    const r3 = handleMarkerClick(r2.state, 'e4', 'red', 1000 + TRIPLE_CLICK_WINDOW_MS);
    expect(r3.lockedNow).toBe(true);
    expect(r3.state.markers).toEqual([{ square: 'e4', color: 'red', locked: true }]);
  });

  it('does NOT lock a square marker if the 3 clicks span more than 2000ms', () => {
    let state = createEmptyAnnotations();
    state = handleMarkerClick(state, 'd5', 'blue', 1000).state;
    state = handleMarkerClick(state, 'd5', 'blue', 2500).state;
    // 3001 - 1000 = 2001ms > 2000ms -> first click expired!
    const r3 = handleMarkerClick(state, 'd5', 'blue', 3001);
    expect(r3.lockedNow).toBe(false);
    expect(r3.state.markers).toEqual([{ square: 'd5', color: 'blue', locked: false }]);
  });

  it('locks a newly drawn arrow via lockPendingArrow and preserves locked annotations on clearTemporaryAnnotations', () => {
    let state = createEmptyAnnotations();

    // Add a temporary marker and a locked marker
    state = handleMarkerClick(state, 'a1', 'green', 100).state;
    state = handleMarkerClick(state, 'h8', 'red', 100).state;
    state = handleMarkerClick(state, 'h8', 'red', 200).state;
    state = handleMarkerClick(state, 'h8', 'red', 300).state;

    // Draw arrow 1 (temp), arrow 2 (lock it), arrow 3 (temp), arrow 4 (lock it)
    state = handleArrowDraw(state, 'e2', 'e4', 'red', 400).state;
    const a2 = handleArrowDraw(state, 'g1', 'f3', 'blue', 500);
    state = a2.state;
    const locked2 = lockPendingArrow(state);
    expect(locked2.locked).toBe(true);
    expect(locked2.arrowId).toBe(a2.createdArrowId);
    state = locked2.state;

    // Calling lockPendingArrow again when nothing is pending returns false
    expect(lockPendingArrow(state).locked).toBe(false);

    state = handleArrowDraw(state, 'b1', 'c3', 'green', 600).state;
    const a4 = handleArrowDraw(state, 'f1', 'c4', 'red', 700);
    state = lockPendingArrow(a4.state).state;

    expect(state.arrows.map((a) => a.order)).toEqual([1, 2, 3, 4]);

    // Clear temporary -> keeps h8 marker and arrows 2 & 4 renumbered to 1 & 2
    const afterClearTemp = clearTemporaryAnnotations(state);
    expect(afterClearTemp.markers).toEqual([{ square: 'h8', color: 'red', locked: true }]);
    expect(afterClearTemp.arrows).toHaveLength(2);
    expect(afterClearTemp.arrows.map((a) => [a.from, a.to, a.order, a.locked])).toEqual([
      ['g1', 'f3', 1, true],
      ['f1', 'c4', 2, true],
    ]);

    // toggleArrowLockById unlocks arrow 1
    const toggled = toggleArrowLockById(afterClearTemp, afterClearTemp.arrows[0].id);
    expect(toggled.arrows[0].locked).toBe(false);

    // clearAllAnnotations removes everything including locked
    const empty = clearAllAnnotations();
    expect(empty.markers).toEqual([]);
    expect(empty.arrows).toEqual([]);
  });

  it('re-drawing an arrow truncates it AND all higher-numbered arrows upwards, and supports step-back undo', () => {
    let state = createEmptyAnnotations();
    state = handleArrowDraw(state, 'e2', 'e4', 'red', 100).state;
    state = handleArrowDraw(state, 'd2', 'd4', 'blue', 200).state;
    state = handleArrowDraw(state, 'c2', 'c4', 'green', 300).state;
    state = handleArrowDraw(state, 'g1', 'f3', 'red', 400).state;
    expect(state.arrows.map((a) => a.order)).toEqual([1, 2, 3, 4]);

    // Step back 1 arrow (undoLastArrow) removes #4 only
    state = undoLastArrow(state);
    expect(state.arrows.map((a) => [a.from, a.to, a.order])).toEqual([
      ['e2', 'e4', 1],
      ['d2', 'd4', 2],
      ['c2', 'c4', 3],
    ]);

    // Re-drawing #2 (d2->d4 in blue) cuts #2 AND #3 upwards!
    state = handleArrowDraw(state, 'd2', 'd4', 'blue', 500).state;
    expect(state.arrows).toHaveLength(1);
    expect(state.arrows.map((a) => [a.from, a.to, a.order])).toEqual([['e2', 'e4', 1]]);

    // Cutting #1 via truncateArrowsFromIndex(0) clears 1..N
    state = handleArrowDraw(state, 'a2', 'a4', 'green', 600).state;
    state = truncateArrowsFromId(state, state.arrows[0].id);
    expect(state.arrows).toHaveLength(0);

    // undoLastAnnotation falls back to removing the last marker when no arrows remain
    state = handleMarkerClick(state, 'e4', 'red', 700).state;
    state = handleMarkerClick(state, 'd5', 'blue', 800).state;
    state = undoLastAnnotation(state);
    expect(state.markers).toEqual([{ square: 'e4', color: 'red', locked: false }]);

    // truncateArrowsFromIndex out of bounds is safe no-op
    expect(truncateArrowsFromIndex(state, 5).arrows).toEqual([]);
  });

  it('computes 90-degree L-shaped knight arrows for all 8 knight jumps across all 3 orientations', () => {
    const knightTargets = ['e6', 'f5', 'f3', 'e2', 'c2', 'b3', 'b5', 'c6'];
    const orientations: BoardOrientation[] = ['white', 'black', 'side'];

    for (const orientation of orientations) {
      for (const to of knightTargets) {
        const geom = computeArrowGeometry('d4', to, orientation);
        expect(geom.isKnight).toBe(true);
        expect(geom.points).toHaveLength(3);

        const [p0, elbow, p2] = geom.points;
        // Badge sits directly on the 90° elbow
        expect(geom.badgePos).toEqual(elbow);

        // Two legs must be strictly orthogonal (dot product == 0)
        const v1x = elbow[0] - p0[0];
        const v1y = elbow[1] - p0[1];
        const v2x = p2[0] - elbow[0];
        const v2y = p2[1] - elbow[1];
        expect(Math.abs(v1x * v2x + v1y * v2y)).toBeLessThan(1e-6);

        // First leg (from square center to elbow) must be the 2-square (200 unit) leg
        const len1 = Math.hypot(v1x, v1y);
        expect(len1).toBeGreaterThan(150);
      }

      // Straight arrow check
      const straight = computeArrowGeometry('d4', 'd7', orientation);
      expect(straight.isKnight).toBe(false);
      expect(straight.points).toHaveLength(2);
    }
  });
});
