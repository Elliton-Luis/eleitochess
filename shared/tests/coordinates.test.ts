import { describe, expect, it } from 'vitest';
import {
  FILES,
  RANKS,
  getOrderedSquares,
  gridPosToSquare,
  isLightSquare,
  normalizedPointToSquare,
  squareToGridPos,
  togglePlayerFlip,
  type BoardOrientation,
} from '../src/index.js';

const ORIENTATIONS: BoardOrientation[] = ['white', 'black', 'side'];

describe('coordinates', () => {
  it('maintains exact bijection square <-> gridPos across all 64 squares and 3 orientations', () => {
    for (const orientation of ORIENTATIONS) {
      const seenGrid = new Set<string>();
      for (const file of FILES) {
        for (const rank of RANKS) {
          const sq = `${file}${rank}`;
          const pos = squareToGridPos(sq, orientation);
          expect(pos.col).toBeGreaterThanOrEqual(0);
          expect(pos.col).toBeLessThanOrEqual(7);
          expect(pos.row).toBeGreaterThanOrEqual(0);
          expect(pos.row).toBeLessThanOrEqual(7);
          seenGrid.add(`${pos.col},${pos.row}`);

          const roundTrip = gridPosToSquare(pos, orientation);
          expect(roundTrip).toBe(sq);
        }
      }
      expect(seenGrid.size).toBe(64);
    }
  });

  it('places White on bottom in white view, Black on bottom in black view, and White left / Black right in side 90° view', () => {
    // White view: a1 bottom-left (col 0, row 7), h8 top-right (col 7, row 0)
    expect(squareToGridPos('a1', 'white')).toEqual({ col: 0, row: 7 });
    expect(squareToGridPos('h1', 'white')).toEqual({ col: 7, row: 7 });
    expect(squareToGridPos('a8', 'white')).toEqual({ col: 0, row: 0 });
    expect(squareToGridPos('h8', 'white')).toEqual({ col: 7, row: 0 });

    // Black view: h8 bottom-left (col 0, row 7), a1 top-right (col 7, row 0)
    expect(squareToGridPos('h8', 'black')).toEqual({ col: 0, row: 7 });
    expect(squareToGridPos('a1', 'black')).toEqual({ col: 7, row: 0 });

    // Side 90° spectator view: White ranks 1-2 on cols 0-1, Black ranks 7-8 on cols 6-7
    expect(squareToGridPos('a1', 'side')).toEqual({ col: 0, row: 0 });
    expect(squareToGridPos('h1', 'side')).toEqual({ col: 0, row: 7 });
    expect(squareToGridPos('a2', 'side')).toEqual({ col: 1, row: 0 });
    expect(squareToGridPos('a8', 'side')).toEqual({ col: 7, row: 0 });
    expect(squareToGridPos('h8', 'side')).toEqual({ col: 7, row: 7 });

    for (const orientation of ORIENTATIONS) {
      const ordered = getOrderedSquares(orientation);
      expect(ordered).toHaveLength(64);
      expect(new Set(ordered).size).toBe(64);
      expect(ordered[0]).toBe(gridPosToSquare({ col: 0, row: 0 }, orientation));
      expect(ordered[63]).toBe(gridPosToSquare({ col: 7, row: 7 }, orientation));
    }
  });

  it('never inverts isLightSquare parity regardless of orientation', () => {
    expect(isLightSquare('a1')).toBe(false);
    expect(isLightSquare('h1')).toBe(true);
    expect(isLightSquare('a8')).toBe(true);
    expect(isLightSquare('h8')).toBe(false);

    // Every adjacent square on the visual grid must have opposite color in all 3 orientations
    for (const orientation of ORIENTATIONS) {
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          const sq = gridPosToSquare({ col, row }, orientation);
          if (col < 7) {
            const rightSq = gridPosToSquare({ col: col + 1, row }, orientation);
            expect(isLightSquare(sq)).not.toBe(isLightSquare(rightSq));
          }
          if (row < 7) {
            const downSq = gridPosToSquare({ col, row: row + 1 }, orientation);
            expect(isLightSquare(sq)).not.toBe(isLightSquare(downSq));
          }
        }
      }
    }
  });

  it('maps normalized pointer coordinates accurately and rejects out-of-bounds points', () => {
    expect(normalizedPointToSquare(-0.01, 0.5, 'white')).toBeNull();
    expect(normalizedPointToSquare(1.0, 0.5, 'white')).toBeNull();
    expect(normalizedPointToSquare(0.5, -0.01, 'white')).toBeNull();
    expect(normalizedPointToSquare(0.5, 1.0, 'white')).toBeNull();

    // Top-left cell (col 0, row 0)
    expect(normalizedPointToSquare(0.01, 0.01, 'white')).toBe('a8');
    expect(normalizedPointToSquare(0.01, 0.01, 'black')).toBe('h1');
    expect(normalizedPointToSquare(0.01, 0.01, 'side')).toBe('a1');

    // Bottom-right cell (col 7, row 7)
    expect(normalizedPointToSquare(0.99, 0.99, 'white')).toBe('h1');
    expect(normalizedPointToSquare(0.99, 0.99, 'black')).toBe('a8');
    expect(normalizedPointToSquare(0.99, 0.99, 'side')).toBe('h8');
  });

  it('flips player orientation cleanly between white and black', () => {
    expect(togglePlayerFlip('white')).toBe('black');
    expect(togglePlayerFlip('black')).toBe('white');
    expect(togglePlayerFlip('side')).toBe('white');
  });
});
