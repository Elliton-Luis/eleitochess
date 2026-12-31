import type { BoardOrientation } from './types.js';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

export interface LogicalCoords {
  /** 0 = a .. 7 = h */
  file: number;
  /** 0 = rank 1 .. 7 = rank 8 */
  rank: number;
}

export interface GridPos {
  /** 0..7 left to right on screen */
  col: number;
  /** 0..7 top to bottom on screen */
  row: number;
}

export function isValidSquare(square: string): boolean {
  return /^[a-h][1-8]$/.test(square);
}

export function squareToCoords(square: string): LogicalCoords {
  if (!isValidSquare(square)) {
    throw new Error(`Invalid square: ${square}`);
  }
  return {
    file: square.charCodeAt(0) - 97,
    rank: square.charCodeAt(1) - 49,
  };
}

export function coordsToSquare({ file, rank }: LogicalCoords): string {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) {
    throw new Error(`Out of bounds coords: ${file}, ${rank}`);
  }
  return `${FILES[file]}${RANKS[rank]}`;
}

/**
 * Light/dark square parity ALWAYS depends on logical coordinates, never screen rotation.
 * a1 (0,0) is dark (false); h1 (7,0) is light (true).
 */
export function isLightSquare(square: string): boolean {
  const { file, rank } = squareToCoords(square);
  return (file + rank) % 2 === 1;
}

/**
 * Projects logical board coordinates to visual 8x8 screen grid.
 * - white: White at bottom (rank 1 = row 7), a-file at left (col 0)
 * - black: Black at bottom (rank 8 = row 7), h-file at left (col 0)
 * - side:  Neutral 90° table-side view for spectators!
 *          White sits on the LEFT (ranks 1-2 = cols 0-1),
 *          Black sits on the RIGHT (ranks 7-8 = cols 6-7),
 *          a-file at top (row 0), h-file at bottom (row 7).
 */
export function coordsToGridPos(coords: LogicalCoords, orientation: BoardOrientation): GridPos {
  if (orientation === 'white') {
    return { col: coords.file, row: 7 - coords.rank };
  }
  if (orientation === 'black') {
    return { col: 7 - coords.file, row: coords.rank };
  }
  // 'side' = 90° clockwise rotation of 'white'
  return { col: coords.rank, row: coords.file };
}

export function gridPosToCoords(pos: GridPos, orientation: BoardOrientation): LogicalCoords {
  if (orientation === 'white') {
    return { file: pos.col, rank: 7 - pos.row };
  }
  if (orientation === 'black') {
    return { file: 7 - pos.col, rank: pos.row };
  }
  return { file: pos.row, rank: pos.col };
}

export function squareToGridPos(square: string, orientation: BoardOrientation): GridPos {
  return coordsToGridPos(squareToCoords(square), orientation);
}

export function gridPosToSquare(pos: GridPos, orientation: BoardOrientation): string {
  return coordsToSquare(gridPosToCoords(pos, orientation));
}

/**
 * Returns all 64 squares ordered row-by-row (top-left to bottom-right) for rendering CSS grid.
 */
export function getOrderedSquares(orientation: BoardOrientation): string[] {
  const squares: string[] = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      squares.push(gridPosToSquare({ col, row }, orientation));
    }
  }
  return squares;
}

/**
 * Converts a normalized pointer position (0..1, 0..1) inside the board into a logical square.
 */
export function normalizedPointToSquare(
  normX: number,
  normY: number,
  orientation: BoardOrientation
): string | null {
  if (normX < 0 || normX >= 1 || normY < 0 || normY >= 1) return null;
  const col = Math.min(7, Math.max(0, Math.floor(normX * 8)));
  const row = Math.min(7, Math.max(0, Math.floor(normY * 8)));
  return gridPosToSquare({ col, row }, orientation);
}

export function togglePlayerFlip(current: BoardOrientation): BoardOrientation {
  if (current === 'white') return 'black';
  if (current === 'black') return 'white';
  return 'white';
}
