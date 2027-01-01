import type { ClockState, Color, TimeControlConfig } from './types.js';

export const DEFAULT_BASE_MINUTES = [1, 5, 10] as const;
export const DEFAULT_INCREMENT_SECONDS = [0, 2, 5] as const;

export const MIN_INITIAL_MS = 5_000; // 5 segundos mínimo (evita 0s instantâneo)
export const MAX_INITIAL_MS = 180 * 60_000; // 3 horas máximo
export const MIN_INCREMENT_MS = 0;
export const MAX_INCREMENT_MS = 180_000; // 3 minutos por lance (30s+30s é 100% permitido!)

export const DEFAULT_TIME_CONTROL: TimeControlConfig = {
  initialMs: 10 * 60_000,
  incrementMs: 0,
  unlimited: false,
};

export interface TimePreset {
  id: string;
  label: string;
  category: 'bullet' | 'blitz' | 'rapid' | 'casual';
  config: TimeControlConfig;
}

export const TIME_PRESETS: readonly TimePreset[] = [
  { id: '1+0', label: '1 + 0', category: 'bullet', config: { initialMs: 60_000, incrementMs: 0, unlimited: false } },
  { id: '1+2', label: '1 + 2', category: 'bullet', config: { initialMs: 60_000, incrementMs: 2_000, unlimited: false } },
  { id: '1+5', label: '1 + 5', category: 'bullet', config: { initialMs: 60_000, incrementMs: 5_000, unlimited: false } },
  { id: '5+0', label: '5 + 0', category: 'blitz', config: { initialMs: 300_000, incrementMs: 0, unlimited: false } },
  { id: '5+2', label: '5 + 2', category: 'blitz', config: { initialMs: 300_000, incrementMs: 2_000, unlimited: false } },
  { id: '5+5', label: '5 + 5', category: 'blitz', config: { initialMs: 300_000, incrementMs: 5_000, unlimited: false } },
  { id: '10+0', label: '10 + 0', category: 'rapid', config: { initialMs: 600_000, incrementMs: 0, unlimited: false } },
  { id: '10+2', label: '10 + 2', category: 'rapid', config: { initialMs: 600_000, incrementMs: 2_000, unlimited: false } },
  { id: '10+5', label: '10 + 5', category: 'rapid', config: { initialMs: 600_000, incrementMs: 5_000, unlimited: false } },
  { id: 'unlimited', label: 'Sem relógio', category: 'casual', config: { initialMs: 0, incrementMs: 0, unlimited: true } },
];

export function sanitizeTimeControl(raw: Partial<TimeControlConfig> | undefined): TimeControlConfig {
  if (!raw) return { ...DEFAULT_TIME_CONTROL };
  if (raw.unlimited) {
    return { initialMs: 0, incrementMs: 0, unlimited: true };
  }
  const initialMs = Number.isFinite(raw.initialMs)
    ? Math.min(MAX_INITIAL_MS, Math.max(MIN_INITIAL_MS, Math.round(raw.initialMs!)))
    : DEFAULT_TIME_CONTROL.initialMs;
  const incrementMs = Number.isFinite(raw.incrementMs)
    ? Math.min(MAX_INCREMENT_MS, Math.max(MIN_INCREMENT_MS, Math.round(raw.incrementMs!)))
    : DEFAULT_TIME_CONTROL.incrementMs;

  return {
    initialMs,
    incrementMs: raw.perMove ? 0 : incrementMs,
    unlimited: false,
    ...(raw.perMove ? { perMove: true } : {}),
  };
}

export function formatTimeControlLabel(tc: TimeControlConfig): string {
  if (tc.unlimited) return 'Sem relógio';
  const totalInitSec = Math.round(tc.initialMs / 1000);
  const incSec = Math.round(tc.incrementMs / 1000);

  let baseStr: string;
  if (totalInitSec < 60) {
    baseStr = `${totalInitSec}s`;
  } else if (totalInitSec % 60 === 0) {
    baseStr = `${totalInitSec / 60} min`;
  } else {
    const m = Math.floor(totalInitSec / 60);
    const s = totalInitSec % 60;
    baseStr = `${m}m${String(s).padStart(2, '0')}s`;
  }

  if (tc.perMove) {
    return `⚡ ${baseStr} / lance`;
  }
  return incSec > 0 ? `${baseStr} + ${incSec}s` : baseStr;
}

export function createInitialClock(tc: TimeControlConfig): ClockState {
  if (tc.unlimited) {
    return { whiteMs: 0, blackMs: 0, turnStartedAt: null, running: false };
  }
  return {
    whiteMs: tc.initialMs,
    blackMs: tc.initialMs,
    turnStartedAt: null,
    running: false,
  };
}

export function computeRemainingMs(
  clock: ClockState,
  activeTurn: Color,
  nowMs: number
): { whiteMs: number; blackMs: number } {
  if (!clock.running || clock.turnStartedAt === null) {
    return { whiteMs: Math.max(0, clock.whiteMs), blackMs: Math.max(0, clock.blackMs) };
  }
  const elapsed = Math.max(0, nowMs - clock.turnStartedAt);
  if (activeTurn === 'w') {
    return {
      whiteMs: Math.max(0, clock.whiteMs - elapsed),
      blackMs: Math.max(0, clock.blackMs),
    };
  }
  return {
    whiteMs: Math.max(0, clock.whiteMs),
    blackMs: Math.max(0, clock.blackMs - elapsed),
  };
}

export function formatClockDisplay(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped < 10_000) {
    const sec = Math.floor(clamped / 1000);
    const tenths = Math.floor((clamped % 1000) / 100);
    return `0:${String(sec).padStart(2, '0')}.${tenths}`;
  }
  const totalSec = Math.ceil(clamped / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
