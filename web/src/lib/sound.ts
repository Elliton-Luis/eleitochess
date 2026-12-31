import type { EmoteEvent } from '@eleitochess/shared';

export type SoundPackId = 'wood' | 'clash' | 'synth' | 'silent';

export interface SoundSettings {
  pack: SoundPackId;
  volume: number; // 0..1
  muteSfx: boolean;
  muteEmotes: boolean;
}

export const SOUND_PACKS: ReadonlyArray<{ id: SoundPackId; name: string; desc: string }> = [
  { id: 'wood', name: '🪵 Madeira Clássica', desc: 'Estalo orgânico de tabuleiro de torneio' },
  { id: 'clash', name: '⚔️ Arena Clash', desc: 'Impactos fortes e fanfarra real' },
  { id: 'synth', name: '⚡ Neon Synth', desc: 'Cliques cristalinos e acordes eletrônicos' },
  { id: 'silent', name: '🔇 Silencioso', desc: 'Sem sons de tabuleiro' },
];

const SETTINGS_KEY = 'eleitochess_sound_v2';
let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const len = Math.floor(ctx.sampleRate * 0.25);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return buf;
}

export function loadSoundSettings(): SoundSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return { pack: 'wood', volume: 0.8, muteSfx: false, muteEmotes: false };
    }
    const parsed = JSON.parse(raw) as Partial<SoundSettings>;
    return {
      pack:
        parsed.pack === 'clash' || parsed.pack === 'synth' || parsed.pack === 'silent'
          ? parsed.pack
          : 'wood',
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.min(1, Math.max(0, parsed.volume))
          : 0.8,
      muteSfx: Boolean(parsed.muteSfx),
      muteEmotes: Boolean(parsed.muteEmotes),
    };
  } catch {
    return { pack: 'wood', volume: 0.8, muteSfx: false, muteEmotes: false };
  }
}

export function saveSoundSettings(next: SoundSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
}

export function isSfxMuted(): boolean {
  const s = loadSoundSettings();
  return s.muteSfx || s.pack === 'silent';
}

export function setSfxMuted(muted: boolean): void {
  const s = loadSoundSettings();
  saveSoundSettings({ ...s, muteSfx: muted });
}

export function isEmotesMuted(): boolean {
  return loadSoundSettings().muteEmotes;
}

export function setEmotesMuted(muted: boolean): void {
  const s = loadSoundSettings();
  saveSoundSettings({ ...s, muteEmotes: muted });
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.16,
  delay = 0,
  endFreq?: number
): void {
  const ctx = getCtx();
  if (!ctx) return;
  const vol = loadSoundSettings().volume;
  if (vol <= 0) return;

  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), t0 + duration);
  }

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(gainPeak * vol, t0 + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

/** Realistic wooden thock/clack using bandpass-filtered noise burst + body resonance */
function playWoodTap(freq: number, bodyFreq: number, intensity = 0.24, delay = 0): void {
  const ctx = getCtx();
  if (!ctx) return;
  const vol = loadSoundSettings().volume;
  if (vol <= 0) return;

  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freq, t0);
  filter.Q.setValueAtTime(3.2, t0);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(intensity * vol, t0 + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(t0);
  src.stop(t0 + 0.065);

  // Resonant wooden body thump
  playTone(bodyFreq, 0.05, 'triangle', intensity * 0.65, delay, bodyFreq * 0.55);
}

export function playChessSfx(
  kind: 'move' | 'capture' | 'check' | 'castle' | 'start' | 'end' | 'premove' | 'lock'
): void {
  const s = loadSoundSettings();
  if (s.muteSfx || s.pack === 'silent' || s.volume <= 0) return;

  if (s.pack === 'wood') {
    switch (kind) {
      case 'move':
        playWoodTap(880, 185, 0.26);
        break;
      case 'capture':
        playWoodTap(1450, 130, 0.34);
        playWoodTap(620, 95, 0.2, 0.022);
        break;
      case 'castle':
        playWoodTap(820, 175, 0.24, 0);
        playWoodTap(1040, 210, 0.26, 0.085);
        break;
      case 'check':
        playWoodTap(1200, 240, 0.26);
        playTone(660, 0.09, 'triangle', 0.14, 0.01, 587);
        playTone(880, 0.13, 'triangle', 0.14, 0.09, 784);
        break;
      case 'start':
        playWoodTap(900, 200, 0.2);
        playTone(440, 0.09, 'triangle', 0.12, 0.02);
        playTone(659, 0.14, 'triangle', 0.14, 0.11);
        break;
      case 'end':
        playTone(523, 0.13, 'triangle', 0.14, 0);
        playTone(392, 0.13, 'triangle', 0.14, 0.12);
        playTone(330, 0.24, 'triangle', 0.14, 0.24);
        break;
      case 'premove':
        playWoodTap(1600, 320, 0.15);
        break;
      case 'lock':
        playTone(740, 0.045, 'sine', 0.1, 0);
        playTone(1046, 0.07, 'sine', 0.1, 0.045);
        break;
    }
    return;
  }

  if (s.pack === 'clash') {
    switch (kind) {
      case 'move':
        playTone(260, 0.06, 'square', 0.1, 0, 150);
        playWoodTap(1100, 210, 0.22);
        break;
      case 'capture':
        playTone(190, 0.11, 'sawtooth', 0.18, 0, 65);
        playWoodTap(1800, 110, 0.32);
        break;
      case 'castle':
        playTone(330, 0.07, 'triangle', 0.15, 0);
        playTone(440, 0.09, 'triangle', 0.15, 0.07);
        break;
      case 'check':
        playTone(587, 0.09, 'sawtooth', 0.13, 0);
        playTone(880, 0.15, 'sawtooth', 0.14, 0.08);
        break;
      case 'start':
        playTone(523, 0.08, 'sawtooth', 0.11, 0);
        playTone(659, 0.08, 'sawtooth', 0.11, 0.08);
        playTone(784, 0.09, 'sawtooth', 0.12, 0.16);
        playTone(1046, 0.22, 'triangle', 0.16, 0.24);
        break;
      case 'end':
        playTone(784, 0.1, 'triangle', 0.15, 0);
        playTone(659, 0.1, 'triangle', 0.15, 0.1);
        playTone(523, 0.26, 'triangle', 0.17, 0.2);
        break;
      case 'premove':
        playTone(620, 0.04, 'square', 0.07, 0, 840);
        break;
      case 'lock':
        playTone(880, 0.05, 'triangle', 0.12, 0);
        playTone(1318, 0.08, 'triangle', 0.12, 0.05);
        break;
    }
    return;
  }

  // 'synth' pack
  switch (kind) {
    case 'move':
      playTone(440, 0.06, 'sine', 0.13, 0, 330);
      break;
    case 'capture':
      playTone(660, 0.09, 'sawtooth', 0.12, 0, 220);
      playTone(330, 0.08, 'sine', 0.12, 0.02, 165);
      break;
    case 'castle':
      playTone(440, 0.06, 'sine', 0.11, 0);
      playTone(660, 0.08, 'sine', 0.12, 0.06);
      break;
    case 'check':
      playTone(880, 0.09, 'triangle', 0.13, 0);
      playTone(1174, 0.14, 'sine', 0.14, 0.07);
      break;
    case 'start':
      playTone(392, 0.08, 'sine', 0.12, 0);
      playTone(523, 0.08, 'sine', 0.12, 0.07);
      playTone(784, 0.16, 'sine', 0.14, 0.14);
      break;
    case 'end':
      playTone(587, 0.11, 'sine', 0.13, 0);
      playTone(440, 0.11, 'sine', 0.13, 0.1);
      playTone(293, 0.24, 'sine', 0.14, 0.2);
      break;
    case 'premove':
      playTone(720, 0.04, 'sine', 0.08, 0, 960);
      break;
    case 'lock':
      playTone(987, 0.05, 'sine', 0.1, 0);
      playTone(1479, 0.08, 'sine', 0.1, 0.04);
      break;
  }
}

export function playEmoteSound(kind: EmoteEvent['soundKind']): void {
  const s = loadSoundSettings();
  if (s.muteEmotes || s.muteSfx || s.volume <= 0) return;
  switch (kind ?? 'pop') {
    case 'laugh':
      playTone(480, 0.07, 'triangle', 0.13, 0, 620);
      playTone(540, 0.07, 'triangle', 0.13, 0.085, 680);
      playTone(600, 0.09, 'triangle', 0.13, 0.17, 740);
      break;
    case 'shock':
      playTone(260, 0.18, 'sawtooth', 0.11, 0, 880);
      break;
    case 'crown':
      playTone(523, 0.09, 'triangle', 0.15, 0);
      playTone(659, 0.09, 'triangle', 0.15, 0.09);
      playTone(784, 0.1, 'triangle', 0.15, 0.18);
      playTone(1046, 0.22, 'triangle', 0.16, 0.28);
      break;
    case 'cry':
      playTone(520, 0.13, 'sine', 0.13, 0, 400);
      playTone(400, 0.2, 'sine', 0.13, 0.14, 280);
      break;
    case 'fire':
      playTone(220, 0.08, 'sawtooth', 0.12, 0, 440);
      playTone(440, 0.12, 'sawtooth', 0.12, 0.08, 660);
      break;
    case 'pop':
    default:
      playTone(420, 0.06, 'sine', 0.12, 0, 740);
      break;
  }
}
