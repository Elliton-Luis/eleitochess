import type { EmoteEvent } from '@eleitochess/shared';
import { triggerHaptic } from './deviceUX.ts';

export type SoundPackId = 'sfx' | 'standard' | 'lisp' | 'futuristic' | 'silent';

export interface SoundSettings {
  pack: SoundPackId;
  volume: number; // 0..1
  muteSfx: boolean;
  muteEmotes: boolean;
}

export const SOUND_PACKS: ReadonlyArray<{ id: SoundPackId; name: string; desc: string }> = [
  { id: 'sfx', name: '💥 Impacto Pesado', desc: 'Batidas fortes de madeira, captura pesada e fanfarra' },
  { id: 'standard', name: '🪵 Madeira Torneio', desc: 'Áudio real gravado de peças de madeira em tabuleiro' },
  { id: 'lisp', name: '🎯 Madeira Seca', desc: 'Cliques firmes e limpos de torneio profissional' },
  { id: 'futuristic', name: '⚡ Futurista', desc: 'Efeitos gravados estilo sci-fi / arena' },
  { id: 'silent', name: '🔇 Silencioso', desc: 'Sem sons de tabuleiro' },
];

const SETTINGS_KEY = 'eleitochess_sound_v3';
const VALID_PACKS = new Set<SoundPackId>(['sfx', 'standard', 'lisp', 'futuristic', 'silent']);

let audioCtx: AudioContext | null = null;
const decodedCache = new Map<string, AudioBuffer>();
const inflightCache = new Map<string, Promise<AudioBuffer | null>>();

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

export function loadSoundSettings(): SoundSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return { pack: 'sfx', volume: 0.85, muteSfx: false, muteEmotes: false };
    }
    const parsed = JSON.parse(raw) as Partial<SoundSettings>;
    return {
      pack: VALID_PACKS.has(parsed.pack as SoundPackId) ? (parsed.pack as SoundPackId) : 'sfx',
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.min(1, Math.max(0, parsed.volume))
          : 0.85,
      muteSfx: Boolean(parsed.muteSfx),
      muteEmotes: Boolean(parsed.muteEmotes),
    };
  } catch {
    return { pack: 'sfx', volume: 0.85, muteSfx: false, muteEmotes: false };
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

async function loadAudioBuffer(url: string): Promise<AudioBuffer | null> {
  const existing = decodedCache.get(url);
  if (existing) return existing;
  const inflight = inflightCache.get(url);
  if (inflight) return inflight;

  const ctx = getCtx();
  if (!ctx) return null;

  const promise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.arrayBuffer();
    })
    .then((arr) => ctx.decodeAudioData(arr))
    .then((buf) => {
      decodedCache.set(url, buf);
      inflightCache.delete(url);
      return buf;
    })
    .catch(() => {
      inflightCache.delete(url);
      return null;
    });

  inflightCache.set(url, promise);
  return promise;
}

function playSample(url: string, volumeMultiplier = 1, delaySec = 0): void {
  const ctx = getCtx();
  if (!ctx) return;
  const vol = loadSoundSettings().volume * volumeMultiplier;
  if (vol <= 0) return;

  const playBuf = (buf: AudioBuffer) => {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(1.3, vol);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime + delaySec);
  };

  const cached = decodedCache.get(url);
  if (cached) {
    playBuf(cached);
    return;
  }
  void loadAudioBuffer(url).then((buf) => {
    if (buf) playBuf(buf);
  });
}

/** Preloads the active sound pack in background so first move has 0ms latency */
export function preloadActiveSoundPack(): void {
  const s = loadSoundSettings();
  if (s.pack === 'silent') return;
  const files = ['Move.mp3', 'Capture.mp3', 'Check.mp3', 'GenericNotify.mp3', 'LowTime.mp3', 'Victory.mp3'];
  for (const f of files) {
    void loadAudioBuffer(`/sounds/${s.pack}/${f}`);
  }
}

/** Subtle warm wooden acoustic body thud layered under move/capture for tactile punch */
function playWoodBodyThud(heavy: boolean, delaySec = 0): void {
  const ctx = getCtx();
  if (!ctx) return;
  const vol = loadSoundSettings().volume;
  if (vol <= 0) return;

  const t0 = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(heavy ? 165 : 195, t0);
  osc.frequency.exponentialRampToValueAtTime(heavy ? 48 : 68, t0 + (heavy ? 0.085 : 0.055));

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime((heavy ? 0.26 : 0.16) * vol, t0 + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + (heavy ? 0.095 : 0.065));

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + 0.11);
}

/** Dignified short minor brass cadence for defeat (~0.55s) */
function playDignifiedDefeat(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const vol = loadSoundSettings().volume;
  if (vol <= 0) return;

  const now = ctx.currentTime;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1400, now);
  filter.connect(ctx.destination);

  const note = (freq: number, offset: number, dur: number, peak: number) => {
    const t0 = now + offset;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak * vol, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(filter);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  };

  note(392.0, 0.0, 0.16, 0.18); // G4
  note(311.13, 0.14, 0.18, 0.18); // Eb4
  note(261.63, 0.28, 0.34, 0.22); // C4
  note(130.81, 0.28, 0.36, 0.18); // C3
}

/**
 * Unmistakable CHECKMATE sound: heavy timpani/wood slam + toppling king clack + dramatic resonance.
 */
function playCheckmateImpact(volumeMultiplier = 1): void {
  const ctx = getCtx();
  if (!ctx) return;
  const vol = loadSoundSettings().volume * volumeMultiplier;
  if (vol <= 0) return;

  const now = ctx.currentTime;

  // 1. Deep dramatic timpani / resonant slam
  const boom = ctx.createOscillator();
  const boomGain = ctx.createGain();
  boom.type = 'sine';
  boom.frequency.setValueAtTime(145, now);
  boom.frequency.exponentialRampToValueAtTime(42, now + 0.32);
  boomGain.gain.setValueAtTime(0.0001, now);
  boomGain.gain.linearRampToValueAtTime(0.42 * vol, now + 0.008);
  boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
  boom.connect(boomGain);
  boomGain.connect(ctx.destination);
  boom.start(now);
  boom.stop(now + 0.4);

  // 2. Wooden King toppling onto the board (two rapid woody knocks: fall + settle!)
  playWoodBodyThud(true, 0.0);
  playWoodBodyThud(false, 0.11);

  // 3. Crisp metallic/bell checkmate strike accent
  const bell = ctx.createOscillator();
  const bellGain = ctx.createGain();
  bell.type = 'triangle';
  bell.frequency.setValueAtTime(880, now + 0.03);
  bellGain.gain.setValueAtTime(0.0001, now + 0.03);
  bellGain.gain.linearRampToValueAtTime(0.18 * vol, now + 0.045);
  bellGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
  bell.connect(bellGain);
  bellGain.connect(ctx.destination);
  bell.start(now + 0.03);
  bell.stop(now + 0.45);
}

/**
 * Short (~0.82s), punchy, majestic royal brass & golden chime victory fanfare.
 * Synthesized via Web Audio API with warm filtered brass harmonics + bell shimmer.
 */
function playMajesticVictoryFanfare(volumeMultiplier = 1): void {
  const ctx = getCtx();
  if (!ctx) return;
  const vol = loadSoundSettings().volume * volumeMultiplier;
  if (vol <= 0) return;

  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.min(1.1, vol * 0.88), now);
  master.connect(ctx.destination);

  // Warm brass low-pass filter so harmonics feel regal, never harsh
  const brassFilter = ctx.createBiquadFilter();
  brassFilter.type = 'lowpass';
  brassFilter.frequency.setValueAtTime(2600, now);
  brassFilter.frequency.exponentialRampToValueAtTime(1150, now + 0.82);
  brassFilter.Q.value = 1.2;
  brassFilter.connect(master);

  const playBrass = (
    freq: number,
    startOffset: number,
    duration: number,
    peak: number,
    detuneCents = 0
  ) => {
    const t0 = now + startOffset;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t0);
    if (detuneCents) osc.detune.setValueAtTime(detuneCents, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(brassFilter);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  };

  const playChime = (freq: number, startOffset: number, duration: number, peak: number) => {
    const t0 = now + startOffset;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  };

  // Beat 1 (0.00s): Short noble pickup G4 + C5
  playBrass(392.0, 0.0, 0.13, 0.16, -4);
  playBrass(523.25, 0.0, 0.13, 0.15, 4);

  // Beat 2 (0.11s): Rising royal third E5 + G4
  playBrass(659.25, 0.11, 0.13, 0.18, -3);
  playChime(659.25, 0.11, 0.15, 0.14);

  // Beat 3 (0.22s): Grand majestic C-major coronation chord (C3 + G3 + C4 + G4 + C5 + E5 + G5 + C6 shimmer)
  playBrass(130.81, 0.22, 0.62, 0.22, 0); // Deep regal bass C3
  playBrass(261.63, 0.22, 0.6, 0.18, -5);
  playBrass(392.0, 0.22, 0.58, 0.16, 4);
  playBrass(523.25, 0.22, 0.58, 0.19, -4);
  playBrass(659.25, 0.22, 0.56, 0.17, 5);
  playBrass(783.99, 0.22, 0.55, 0.14, 0);
  playChime(1046.5, 0.22, 0.62, 0.18); // Golden bell C6 shimmer
  playChime(1567.98, 0.24, 0.5, 0.07); // Subtle G6 sparkle
}

export function playChessSfx(
  kind:
    | 'move'
    | 'capture'
    | 'check'
    | 'checkmate'
    | 'castle'
    | 'start'
    | 'end'
    | 'victory'
    | 'defeat'
    | 'lowTime'
    | 'premove'
    | 'lock'
): void {
  const s = loadSoundSettings();
  // Always respect device haptics independently of audio mute
  if (kind === 'move' || kind === 'castle') triggerHaptic('move');
  else if (kind === 'capture') triggerHaptic('capture');
  else if (kind === 'check') triggerHaptic('check');
  else if (kind === 'lowTime') triggerHaptic('lowTime');
  else if (kind === 'checkmate' || kind === 'victory' || kind === 'defeat' || kind === 'end') {
    triggerHaptic('end');
  }

  if (s.muteSfx || s.pack === 'silent' || s.volume <= 0) return;

  const base = `/sounds/${s.pack}`;
  switch (kind) {
    case 'move':
      playSample(`${base}/Move.mp3`, 1.0);
      playWoodBodyThud(false);
      break;
    case 'capture':
      playSample(`${base}/Capture.mp3`, 1.15);
      playWoodBodyThud(true);
      break;
    case 'castle':
      playSample(`${base}/Move.mp3`, 0.95, 0);
      playWoodBodyThud(false, 0);
      playSample(`${base}/Move.mp3`, 1.05, 0.09);
      playWoodBodyThud(false, 0.09);
      break;
    case 'check':
      playSample(`${base}/Check.mp3`, 1.15);
      playWoodBodyThud(true);
      break;
    case 'checkmate':
      playCheckmateImpact(1.0);
      break;
    case 'start':
      playSample(`${base}/GenericNotify.mp3`, 1.0);
      break;
    case 'victory':
      playMajesticVictoryFanfare(1.0);
      break;
    case 'end':
      playSample(`${base}/GenericNotify.mp3`, 0.95);
      break;
    case 'defeat':
      playDignifiedDefeat();
      break;
    case 'lowTime':
      playSample(`${base}/LowTime.mp3`, 1.15);
      break;
    case 'premove':
      playSample(`${base}/Confirmation.mp3`, 0.72);
      break;
    case 'lock':
      playSample(`${base}/Confirmation.mp3`, 0.85);
      break;
  }
}

function playEmoteTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'triangle',
  gainPeak = 0.14,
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
  gain.gain.linearRampToValueAtTime(gainPeak * vol, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export function playEmoteSound(kind: EmoteEvent['soundKind']): void {
  const s = loadSoundSettings();
  if (s.muteEmotes || s.muteSfx || s.volume <= 0) return;
  switch (kind ?? 'pop') {
    case 'laugh':
      playEmoteTone(480, 0.075, 'triangle', 0.14, 0, 620);
      playEmoteTone(540, 0.075, 'triangle', 0.14, 0.09, 680);
      playEmoteTone(600, 0.095, 'triangle', 0.14, 0.18, 760);
      break;
    case 'shock':
      playEmoteTone(260, 0.2, 'sawtooth', 0.12, 0, 880);
      break;
    case 'crown':
      playMajesticVictoryFanfare(0.62);
      break;
    case 'cry':
      playEmoteTone(520, 0.14, 'sine', 0.14, 0, 400);
      playEmoteTone(400, 0.22, 'sine', 0.14, 0.15, 270);
      break;
    case 'fire':
      playEmoteTone(220, 0.09, 'sawtooth', 0.13, 0, 460);
      playEmoteTone(460, 0.13, 'sawtooth', 0.13, 0.08, 700);
      break;
    case 'pop':
    default:
      playEmoteTone(420, 0.07, 'sine', 0.12, 0, 740);
      break;
  }
}
