import type { EmoteEvent } from '@eleitochess/shared';

const MUTE_SFX_KEY = 'eleitochess_mute_sfx';
const MUTE_EMOTES_KEY = 'eleitochess_mute_emotes';

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function isSfxMuted(): boolean {
  return localStorage.getItem(MUTE_SFX_KEY) === '1';
}

export function setSfxMuted(muted: boolean): void {
  localStorage.setItem(MUTE_SFX_KEY, muted ? '1' : '0');
}

export function isEmotesMuted(): boolean {
  return localStorage.getItem(MUTE_EMOTES_KEY) === '1';
}

export function setEmotesMuted(muted: boolean): void {
  localStorage.setItem(MUTE_EMOTES_KEY, muted ? '1' : '0');
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.14,
  delay = 0,
  endFreq?: number
): void {
  const ctx = getCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
  }

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export function playChessSfx(
  kind: 'move' | 'capture' | 'check' | 'castle' | 'start' | 'end' | 'premove' | 'lock'
): void {
  if (isSfxMuted()) return;
  switch (kind) {
    case 'move':
      playTone(230, 0.065, 'triangle', 0.18, 0, 140);
      break;
    case 'capture':
      playTone(170, 0.09, 'sawtooth', 0.15, 0, 75);
      playTone(340, 0.05, 'triangle', 0.1, 0.01, 180);
      break;
    case 'castle':
      playTone(220, 0.06, 'triangle', 0.15, 0, 150);
      playTone(280, 0.06, 'triangle', 0.15, 0.07, 190);
      break;
    case 'check':
      playTone(587, 0.09, 'square', 0.1, 0, 520);
      playTone(784, 0.12, 'square', 0.1, 0.08, 660);
      break;
    case 'start':
      playTone(440, 0.09, 'triangle', 0.12, 0);
      playTone(554, 0.09, 'triangle', 0.12, 0.08);
      playTone(659, 0.16, 'triangle', 0.14, 0.16);
      break;
    case 'end':
      playTone(523, 0.12, 'triangle', 0.14, 0);
      playTone(392, 0.12, 'triangle', 0.14, 0.12);
      playTone(330, 0.22, 'triangle', 0.14, 0.24);
      break;
    case 'premove':
      playTone(480, 0.04, 'sine', 0.08, 0, 620);
      break;
    case 'lock':
      playTone(680, 0.05, 'sine', 0.09, 0);
      playTone(960, 0.07, 'sine', 0.09, 0.045);
      break;
  }
}

export function playEmoteSound(kind: EmoteEvent['soundKind']): void {
  if (isEmotesMuted() || isSfxMuted()) return;
  switch (kind ?? 'pop') {
    case 'laugh':
      playTone(480, 0.07, 'triangle', 0.12, 0, 600);
      playTone(520, 0.07, 'triangle', 0.12, 0.09, 640);
      playTone(560, 0.09, 'triangle', 0.12, 0.18, 700);
      break;
    case 'shock':
      playTone(280, 0.18, 'sawtooth', 0.1, 0, 820);
      break;
    case 'crown':
      playTone(523, 0.09, 'triangle', 0.14, 0);
      playTone(659, 0.09, 'triangle', 0.14, 0.09);
      playTone(784, 0.11, 'triangle', 0.14, 0.18);
      playTone(1046, 0.2, 'triangle', 0.15, 0.28);
      break;
    case 'cry':
      playTone(520, 0.13, 'sine', 0.12, 0, 410);
      playTone(410, 0.18, 'sine', 0.12, 0.14, 300);
      break;
    case 'fire':
      playTone(220, 0.08, 'sawtooth', 0.11, 0, 440);
      playTone(440, 0.11, 'sawtooth', 0.11, 0.08, 660);
      break;
    case 'pop':
    default:
      playTone(420, 0.06, 'sine', 0.11, 0, 720);
      break;
  }
}
