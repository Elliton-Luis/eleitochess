import { squareToGridPos } from './coordinates.js';
import type { AnnotationColor, BoardArrow, BoardOrientation, SquareMarker } from './types.js';

export const TRIPLE_CLICK_WINDOW_MS = 2000;

export interface AnnotationsState {
  markers: SquareMarker[];
  arrows: BoardArrow[];
  /** Click timestamps per square for detecting 3 clicks within 2000ms to lock a square marker */
  markerClickHistory: Record<string, number[]>;
  /** Arrow just created via right-drag; an immediate left-click locks it permanently */
  pendingLockArrowId: string | null;
}

export function createEmptyAnnotations(): AnnotationsState {
  return {
    markers: [],
    arrows: [],
    markerClickHistory: {},
    pendingLockArrowId: null,
  };
}

function renumberArrows(arrows: BoardArrow[]): BoardArrow[] {
  return arrows.map((arrow, idx) => ({ ...arrow, order: idx + 1 }));
}

/**
 * Handles right-click (or marker tap) on a square:
 * - 1 click toggles a temporary marker of `color` (or updates color).
 * - 3 clicks on the same square within 2000ms LOCKS the marker (`locked: true`),
 *   so it stays permanently across moves until explicitly removed.
 */
export function handleMarkerClick(
  state: AnnotationsState,
  square: string,
  color: AnnotationColor,
  nowMs: number
): { state: AnnotationsState; lockedNow: boolean } {
  const prevHistory = state.markerClickHistory[square] ?? [];
  const recentClicks = [...prevHistory.filter((t) => nowMs - t <= TRIPLE_CLICK_WINDOW_MS), nowMs];
  const existingIdx = state.markers.findIndex((m) => m.square === square);
  const existing = existingIdx >= 0 ? state.markers[existingIdx] : null;

  // Triple click within 2 seconds -> lock this square marker!
  if (recentClicks.length >= 3) {
    const nextMarkers = [...state.markers];
    const lockedMarker: SquareMarker = { square, color, locked: true };
    if (existingIdx >= 0) {
      nextMarkers[existingIdx] = lockedMarker;
    } else {
      nextMarkers.push(lockedMarker);
    }
    return {
      lockedNow: true,
      state: {
        ...state,
        markers: nextMarkers,
        markerClickHistory: { ...state.markerClickHistory, [square]: [] },
        pendingLockArrowId: null,
      },
    };
  }

  // Normal single/double click toggle
  const nextMarkers = [...state.markers];
  if (existing) {
    if (existing.color === color) {
      // Remove existing marker (works for both unlocked and locked when explicitly right-clicked)
      nextMarkers.splice(existingIdx, 1);
    } else {
      // Switch color, keeping locked status if it was locked
      nextMarkers[existingIdx] = { ...existing, color };
    }
  } else {
    nextMarkers.push({ square, color, locked: false });
  }

  return {
    lockedNow: false,
    state: {
      ...state,
      markers: nextMarkers,
      markerClickHistory: { ...state.markerClickHistory, [square]: recentClicks },
      pendingLockArrowId: null,
    },
  };
}

/**
 * Handles finishing a right-drag arrow from `from` to `to`:
 * - If `from === to`, delegates to `handleMarkerClick`.
 * - Adds a numbered arrow (`order: 1, 2, 3...`) and marks it as `pendingLockArrowId`
 *   so the player can left-click to lock it permanently.
 * - Re-drawing the same arrow with the same color removes it and cleanly renumbers the rest.
 */
export function handleArrowDraw(
  state: AnnotationsState,
  from: string,
  to: string,
  color: AnnotationColor,
  nowMs: number,
  lockImmediately = false
): { state: AnnotationsState; createdArrowId: string | null } {
  if (from === to) {
    const res = handleMarkerClick(state, from, color, nowMs);
    return { state: res.state, createdArrowId: null };
  }

  const existingIdx = state.arrows.findIndex((a) => a.from === from && a.to === to);
  if (existingIdx >= 0) {
    const existing = state.arrows[existingIdx];
    if (existing.color === color) {
      // Truncate from this arrow upwards (removing #k removes #k..#N so sequence stays coherent)
      const remaining = state.arrows.slice(0, existingIdx);
      const pendingStillExists = remaining.some((a) => a.id === state.pendingLockArrowId);
      return {
        createdArrowId: null,
        state: {
          ...state,
          arrows: renumberArrows(remaining),
          pendingLockArrowId: pendingStillExists ? state.pendingLockArrowId : null,
        },
      };
    }
    // Change color and optionally lock
    const updated = state.arrows.map((a, i) =>
      i === existingIdx ? { ...a, color, locked: lockImmediately ? true : a.locked } : a
    );
    return {
      createdArrowId: existing.id,
      state: {
        ...state,
        arrows: updated,
        pendingLockArrowId: lockImmediately ? null : existing.id,
      },
    };
  }

  const id = `${from}-${to}-${nowMs}-${state.arrows.length}`;
  const newArrow: BoardArrow = {
    id,
    from,
    to,
    color,
    locked: lockImmediately,
    order: state.arrows.length + 1,
  };

  return {
    createdArrowId: id,
    state: {
      ...state,
      arrows: [...state.arrows, newArrow],
      pendingLockArrowId: lockImmediately ? null : id,
    },
  };
}

/**
 * Locks the most recently drawn arrow when the user left-clicks right after drawing it.
 * Returns `locked: true` if an arrow was locked (so the UI knows not to clear temporary annotations).
 */
export function lockPendingArrow(state: AnnotationsState): {
  state: AnnotationsState;
  locked: boolean;
  arrowId: string | null;
} {
  if (!state.pendingLockArrowId) {
    return { state, locked: false, arrowId: null };
  }
  const targetId = state.pendingLockArrowId;
  const exists = state.arrows.some((a) => a.id === targetId);
  if (!exists) {
    return { state: { ...state, pendingLockArrowId: null }, locked: false, arrowId: null };
  }

  return {
    locked: true,
    arrowId: targetId,
    state: {
      ...state,
      arrows: state.arrows.map((a) => (a.id === targetId ? { ...a, locked: true } : a)),
      pendingLockArrowId: null,
    },
  };
}

/**
 * Locks or unlocks a specific arrow by ID (useful for clicking its number badge directly).
 */
export function toggleArrowLockById(state: AnnotationsState, arrowId: string): AnnotationsState {
  return {
    ...state,
    arrows: state.arrows.map((a) => (a.id === arrowId ? { ...a, locked: !a.locked } : a)),
    pendingLockArrowId: state.pendingLockArrowId === arrowId ? null : state.pendingLockArrowId,
  };
}

/**
 * Removes arrow at `index` (0-based) AND all arrows drawn after it ("cortando para cima").
 */
export function truncateArrowsFromIndex(state: AnnotationsState, index: number): AnnotationsState {
  if (index < 0 || index >= state.arrows.length) return state;
  const remaining = renumberArrows(state.arrows.slice(0, index));
  const pendingStillExists = remaining.some((a) => a.id === state.pendingLockArrowId);
  return {
    ...state,
    arrows: remaining,
    pendingLockArrowId: pendingStillExists ? state.pendingLockArrowId : null,
  };
}

/**
 * Removes the arrow with `arrowId` AND all arrows after it ("cortando para cima").
 */
export function truncateArrowsFromId(state: AnnotationsState, arrowId: string): AnnotationsState {
  const idx = state.arrows.findIndex((a) => a.id === arrowId);
  if (idx < 0) return state;
  return truncateArrowsFromIndex(state, idx);
}

/**
 * Steps back 1 arrow (removes the most recently drawn arrow).
 */
export function undoLastArrow(state: AnnotationsState): AnnotationsState {
  if (state.arrows.length === 0) return state;
  return truncateArrowsFromIndex(state, state.arrows.length - 1);
}

/**
 * Steps back 1 annotation: removes the last arrow if any exist, otherwise removes the last square marker.
 */
export function undoLastAnnotation(state: AnnotationsState): AnnotationsState {
  if (state.arrows.length > 0) {
    return undoLastArrow(state);
  }
  if (state.markers.length > 0) {
    return {
      ...state,
      markers: state.markers.slice(0, -1),
      pendingLockArrowId: null,
    };
  }
  return state;
}

/**
 * Clears ONLY temporary (unlocked) markers and arrows.
 * All locked markers and locked arrows remain untouched, with clean sequential numbering.
 */
export function clearTemporaryAnnotations(state: AnnotationsState): AnnotationsState {
  const lockedMarkers = state.markers.filter((m) => m.locked);
  const lockedArrows = renumberArrows(state.arrows.filter((a) => a.locked));
  return {
    ...state,
    markers: lockedMarkers,
    arrows: lockedArrows,
    pendingLockArrowId: null,
  };
}

export function clearAllAnnotations(): AnnotationsState {
  return createEmptyAnnotations();
}

export interface ArrowSvgGeometry {
  isKnight: boolean;
  /** SVG polyline/path points in an 800x800 viewBox (100 units per square) */
  points: Array<[number, number]>;
  /** Final arrowhead tip coordinates */
  tip: [number, number];
  /** Angle in radians pointing into the arrowhead tip */
  angleRad: number;
  /** Coordinates for the numbered sequence badge (1, 2, 3...) */
  badgePos: [number, number];
}

/**
 * Computes exact Chess.com-style arrow geometry in an 800x800 SVG space:
 * - Straight arrow for regular moves.
 * - Crisp 90-degree L-shaped arrow for Knight moves (long 2-square leg first, then 1-square turn).
 * - Automatically adapts to all 3 orientations (white, black, side 90°).
 */
export function computeArrowGeometry(
  from: string,
  to: string,
  orientation: BoardOrientation
): ArrowSvgGeometry {
  const start = squareToGridPos(from, orientation);
  const end = squareToGridPos(to, orientation);

  const x1 = start.col * 100 + 50;
  const y1 = start.row * 100 + 50;
  const x2 = end.col * 100 + 50;
  const y2 = end.row * 100 + 50;

  const dCol = end.col - start.col;
  const dRow = end.row - start.row;
  const isKnight =
    (Math.abs(dCol) === 2 && Math.abs(dRow) === 1) ||
    (Math.abs(dCol) === 1 && Math.abs(dRow) === 2);

  if (isKnight) {
    // Chess.com convention: travel along the 2-square axis first, then turn 90° into the target
    const elbowX = Math.abs(dCol) === 2 ? x2 : x1;
    const elbowY = Math.abs(dCol) === 2 ? y1 : y2;

    const dx1 = elbowX - x1;
    const dy1 = elbowY - y1;
    const len1 = Math.hypot(dx1, dy1) || 1;
    const startTrim = 22;
    const sx = x1 + (dx1 / len1) * startTrim;
    const sy = y1 + (dy1 / len1) * startTrim;

    const dx2 = x2 - elbowX;
    const dy2 = y2 - elbowY;
    const len2 = Math.hypot(dx2, dy2) || 1;
    const angleRad = Math.atan2(dy2, dx2);
    const tipInset = 18;
    const tipX = x2 - (dx2 / len2) * tipInset;
    const tipY = y2 - (dy2 / len2) * tipInset;
    const shaftEndX = tipX - (dx2 / len2) * 20;
    const shaftEndY = tipY - (dy2 / len2) * 20;

    return {
      isKnight: true,
      points: [
        [sx, sy],
        [elbowX, elbowY],
        [shaftEndX, shaftEndY],
      ],
      tip: [tipX, tipY],
      angleRad,
      // Place order number right on the clean 90° bend of the L
      badgePos: [elbowX, elbowY],
    };
  }

  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy) || 1;
  const angleRad = Math.atan2(dy, dx);
  const startTrim = 22;
  const tipInset = 18;

  const sx = x1 + (dx / dist) * startTrim;
  const sy = y1 + (dy / dist) * startTrim;
  const tipX = x2 - (dx / dist) * tipInset;
  const tipY = y2 - (dy / dist) * tipInset;
  const shaftEndX = tipX - (dx / dist) * 20;
  const shaftEndY = tipY - (dy / dist) * 20;

  return {
    isKnight: false,
    points: [
      [sx, sy],
      [shaftEndX, shaftEndY],
    ],
    tip: [tipX, tipY],
    angleRad,
    // Place badge slightly closer to origin (42%) so it never collides with arrowhead
    badgePos: [x1 + dx * 0.42, y1 + dy * 0.42],
  };
}
