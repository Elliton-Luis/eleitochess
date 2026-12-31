import { describe, expect, it } from 'vitest';
import {
  computeRemainingMs,
  createInitialClock,
  DEFAULT_BASE_MINUTES,
  DEFAULT_INCREMENT_SECONDS,
  formatClockDisplay,
  formatTimeControlLabel,
  MAX_INCREMENT_MS,
  MAX_INITIAL_MS,
  MIN_INCREMENT_MS,
  MIN_INITIAL_MS,
  sanitizeTimeControl,
  TIME_PRESETS,
} from '../src/index.js';

describe('timeControl', () => {
  it('exposes default presets for 1/5/10 min x 0/2/5s plus unlimited', () => {
    expect(DEFAULT_BASE_MINUTES).toEqual([1, 5, 10]);
    expect(DEFAULT_INCREMENT_SECONDS).toEqual([0, 2, 5]);

    for (const min of DEFAULT_BASE_MINUTES) {
      for (const inc of DEFAULT_INCREMENT_SECONDS) {
        const preset = TIME_PRESETS.find((p) => p.id === `${min}+${inc}`);
        expect(preset).toBeDefined();
        expect(preset?.config).toEqual({
          initialMs: min * 60_000,
          incrementMs: inc * 1_000,
          unlimited: false,
        });
      }
    }

    const unlimited = TIME_PRESETS.find((p) => p.id === 'unlimited');
    expect(unlimited?.config.unlimited).toBe(true);
    expect(formatTimeControlLabel(unlimited!.config)).toBe('Sem relógio');
  });

  it('supports extreme custom combinations like 30s + 30s and formats labels clearly', () => {
    const tc3030 = sanitizeTimeControl({
      initialMs: 30_000,
      incrementMs: 30_000,
      unlimited: false,
    });
    expect(tc3030).toEqual({ initialMs: 30_000, incrementMs: 30_000, unlimited: false });
    expect(formatTimeControlLabel(tc3030)).toBe('30s + 30s');

    expect(
      formatTimeControlLabel({ initialMs: 90_000, incrementMs: 5_000, unlimited: false })
    ).toBe('1m30s + 5s');
    expect(
      formatTimeControlLabel({ initialMs: 5 * 60_000, incrementMs: 0, unlimited: false })
    ).toBe('5 min');
  });

  it('clamps out-of-range time control values safely', () => {
    const tooSmall = sanitizeTimeControl({ initialMs: 100, incrementMs: -500, unlimited: false });
    expect(tooSmall.initialMs).toBe(MIN_INITIAL_MS);
    expect(tooSmall.incrementMs).toBe(MIN_INCREMENT_MS);

    const tooBig = sanitizeTimeControl({
      initialMs: 999 * 60_000,
      incrementMs: 999_000,
      unlimited: false,
    });
    expect(tooBig.initialMs).toBe(MAX_INITIAL_MS);
    expect(tooBig.incrementMs).toBe(MAX_INCREMENT_MS);

    const unlimited = sanitizeTimeControl({ initialMs: 60_000, incrementMs: 5_000, unlimited: true });
    expect(unlimited).toEqual({ initialMs: 0, incrementMs: 0, unlimited: true });
  });

  it('computes exact remaining milliseconds for active turn and never goes negative', () => {
    const clock = createInitialClock({ initialMs: 60_000, incrementMs: 2_000, unlimited: false });
    // Paused clock returns stored values unchanged
    expect(computeRemainingMs(clock, 'w', 50_000)).toEqual({ whiteMs: 60_000, blackMs: 60_000 });

    clock.running = true;
    clock.turnStartedAt = 10_000;

    expect(computeRemainingMs(clock, 'w', 25_000)).toEqual({ whiteMs: 45_000, blackMs: 60_000 });
    expect(computeRemainingMs(clock, 'b', 25_000)).toEqual({ whiteMs: 60_000, blackMs: 45_000 });
    // Overdue clamps at 0
    expect(computeRemainingMs(clock, 'w', 99_000)).toEqual({ whiteMs: 0, blackMs: 60_000 });
  });

  it('formats clock display with tenths below 10s and MM:SS / H:MM:SS above', () => {
    expect(formatClockDisplay(0)).toBe('0:00.0');
    expect(formatClockDisplay(9_950)).toBe('0:09.9');
    expect(formatClockDisplay(3_400)).toBe('0:03.4');
    expect(formatClockDisplay(10_000)).toBe('00:10');
    expect(formatClockDisplay(300_000)).toBe('05:00');
    expect(formatClockDisplay(3_661_000)).toBe('1:01:01');
  });
});
