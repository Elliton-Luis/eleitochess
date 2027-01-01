import { useEffect, type RefObject } from 'react';

export interface DevicePrefs {
  /** Anti-Missclick mode: requires confirming move before sending (OFF by default) */
  confirmMove: boolean;
  /** Gentle mobile vibration on moves/captures/checks/low-time (ON by default) */
  haptics: boolean;
  /** Keep screen awake during matches via Screen Wake Lock API (ON by default) */
  wakeLock: boolean;
  /** Lock page scroll on mobile during active matches so touching/dragging pieces never causes missclicks (ON by default) */
  boardScrollLock: boolean;
}

const PREFS_KEY = 'eleitochess_device_prefs_v1';

const DEFAULT_PREFS: DevicePrefs = {
  confirmMove: false,
  haptics: true,
  wakeLock: true,
  boardScrollLock: true,
};

const listeners = new Set<(prefs: DevicePrefs) => void>();

export function loadDevicePrefs(): DevicePrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<DevicePrefs>;
    return {
      confirmMove: Boolean(parsed.confirmMove ?? DEFAULT_PREFS.confirmMove),
      haptics: parsed.haptics !== undefined ? Boolean(parsed.haptics) : DEFAULT_PREFS.haptics,
      wakeLock: parsed.wakeLock !== undefined ? Boolean(parsed.wakeLock) : DEFAULT_PREFS.wakeLock,
      boardScrollLock:
        parsed.boardScrollLock !== undefined
          ? Boolean(parsed.boardScrollLock)
          : DEFAULT_PREFS.boardScrollLock,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveDevicePrefs(next: DevicePrefs): DevicePrefs {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  for (const fn of listeners) fn(next);
  return next;
}

export function subscribeDevicePrefs(fn: (prefs: DevicePrefs) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Light, tactile mobile haptics (completely silent/no-op on desktop or when disabled).
 */
export function triggerHaptic(
  kind: 'move' | 'capture' | 'check' | 'lowTime' | 'end' | 'confirm'
): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (!loadDevicePrefs().haptics) return;

  try {
    switch (kind) {
      case 'move':
        navigator.vibrate(10);
        break;
      case 'confirm':
        navigator.vibrate(8);
        break;
      case 'capture':
        navigator.vibrate(22);
        break;
      case 'check':
        navigator.vibrate([18, 28, 24]);
        break;
      case 'lowTime':
        navigator.vibrate([12, 22, 12]);
        break;
      case 'end':
        navigator.vibrate([22, 36, 40]);
        break;
    }
  } catch {
    // Ignore unsupported vibration errors
  }
}

/**
 * Prevents phone screen from dimming/sleeping during matches using the native Screen Wake Lock API.
 * Automatically re-acquires when returning to the tab and releases cleanly on unmount.
 */
export function useScreenWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;

    let sentinel: WakeLockSentinel | null = null;
    let disposed = false;

    const acquire = async () => {
      if (disposed || document.visibilityState !== 'visible') return;
      if (!loadDevicePrefs().wakeLock) return;
      try {
        const wl = (navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinel> };
        }).wakeLock;
        if (wl) {
          sentinel = await wl.request('screen');
        }
      } catch {
        // Silently ignore (e.g. battery saver or unsupported browser)
      }
    };

    const release = () => {
      if (sentinel) {
        sentinel.release().catch(() => {});
        sentinel = null;
      }
    };

    void acquire();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquire();
      } else {
        release();
      }
    };

    const unsub = subscribeDevicePrefs((p) => {
      if (p.wakeLock) void acquire();
      else release();
    });

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      disposed = true;
      unsub();
      document.removeEventListener('visibilitychange', onVisibility);
      release();
    };
  }, [active]);
}

/**
 * Locks viewport scroll & touch pull-to-refresh on mobile screens (<= 920px) during active games
 * so dragging or tapping pieces never moves the screen and causes missclicks.
 * Touch scrolling inside open modals (.modal-card) remains allowed!
 */
export function useMobileBoardScrollLock(
  locked: boolean,
  anchorRef?: RefObject<HTMLElement | null>
): void {
  useEffect(() => {
    if (!locked || typeof window === 'undefined') return;
    const isMobileViewport = window.matchMedia('(max-width: 920px)').matches;
    if (!isMobileViewport) return;

    // Gently frame the board in view before locking scroll
    anchorRef?.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });

    const html = document.documentElement;
    const body = document.body;
    html.classList.add('is-board-scroll-locked');
    body.classList.add('is-board-scroll-locked');

    const preventAccidentalTouchScroll = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      // Allow scrolling inside open modals, horizontal strips, or move lists when intentionally opened
      if (target?.closest('.modal-card, .modal-body, .review-timeline-strip, .moves-list')) {
        return;
      }
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    document.addEventListener('touchmove', preventAccidentalTouchScroll, { passive: false });

    return () => {
      html.classList.remove('is-board-scroll-locked');
      body.classList.remove('is-board-scroll-locked');
      document.removeEventListener('touchmove', preventAccidentalTouchScroll);
    };
  }, [locked, anchorRef]);
}
