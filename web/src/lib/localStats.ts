export interface RivalRecord {
  displayName: string;
  wins: number;
  losses: number;
  draws: number;
  updatedAt: number;
}

export interface LocalStatsStore {
  playerName: string;
  rivals: Record<string, RivalRecord>;
}

const NAME_KEY = 'eleitochess_player_name';
const STATS_KEY = 'eleitochess_h2h_stats_v1';
const WALLET_KEY = 'eleitochess_wallet_v1';
const TOKEN_PREFIX = 'eleitochess_room_token_';

export const INITIAL_WALLET_COINS = 1000;
export const CAPIVARA_AID_COINS = 200;

export function normalizePlayerKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function getSavedPlayerName(): string {
  return localStorage.getItem(NAME_KEY)?.trim() || '';
}

export function savePlayerName(name: string): string {
  const clean = name.trim().slice(0, 24);
  localStorage.setItem(NAME_KEY, clean);
  return clean;
}

export function getRoomToken(roomId: string): string | undefined {
  return localStorage.getItem(`${TOKEN_PREFIX}${roomId}`) ?? undefined;
}

export function saveRoomToken(roomId: string, token: string): void {
  localStorage.setItem(`${TOKEN_PREFIX}${roomId}`, token);
}

export function loadH2hStats(): Record<string, RivalRecord> {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, RivalRecord>;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

export function saveH2hStats(stats: Record<string, RivalRecord>): void {
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
}

export function getRivalRecord(rivalName: string): RivalRecord {
  const key = normalizePlayerKey(rivalName);
  const all = loadH2hStats();
  if (all[key]) return all[key];
  return {
    displayName: rivalName.trim() || 'Rival',
    wins: 0,
    losses: 0,
    draws: 0,
    updatedAt: 0,
  };
}

export function recordMatchResult(
  rivalName: string,
  outcome: 'win' | 'loss' | 'draw'
): RivalRecord {
  const key = normalizePlayerKey(rivalName);
  if (!key) {
    return { displayName: rivalName, wins: 0, losses: 0, draws: 0, updatedAt: Date.now() };
  }
  const all = loadH2hStats();
  const prev = all[key] ?? {
    displayName: rivalName.trim(),
    wins: 0,
    losses: 0,
    draws: 0,
    updatedAt: Date.now(),
  };

  const next: RivalRecord = {
    displayName: rivalName.trim() || prev.displayName,
    wins: prev.wins + (outcome === 'win' ? 1 : 0),
    losses: prev.losses + (outcome === 'loss' ? 1 : 0),
    draws: prev.draws + (outcome === 'draw' ? 1 : 0),
    updatedAt: Date.now(),
  };

  all[key] = next;
  saveH2hStats(all);
  return next;
}

export function exportStatsJson(): string {
  const payload: LocalStatsStore = {
    playerName: getSavedPlayerName(),
    rivals: loadH2hStats(),
  };
  return JSON.stringify(payload, null, 2);
}

export function importStatsJson(raw: string): { ok: boolean; count: number; error?: string } {
  try {
    const parsed = JSON.parse(raw) as Partial<LocalStatsStore>;
    if (!parsed || typeof parsed !== 'object' || !parsed.rivals || typeof parsed.rivals !== 'object') {
      return { ok: false, count: 0, error: 'JSON inválido: campo "rivals" não encontrado.' };
    }
    const merged = loadH2hStats();
    let count = 0;
    for (const [rawKey, rec] of Object.entries(parsed.rivals)) {
      if (!rec || typeof rec !== 'object') continue;
      const key = normalizePlayerKey(rec.displayName || rawKey);
      if (!key) continue;
      merged[key] = {
        displayName: String(rec.displayName || rawKey).slice(0, 24),
        wins: Math.max(0, Math.floor(Number(rec.wins) || 0)),
        losses: Math.max(0, Math.floor(Number(rec.losses) || 0)),
        draws: Math.max(0, Math.floor(Number(rec.draws) || 0)),
        updatedAt: Number(rec.updatedAt) || Date.now(),
      };
      count++;
    }
    saveH2hStats(merged);
    if (typeof parsed.playerName === 'string' && parsed.playerName.trim()) {
      savePlayerName(parsed.playerName);
    }
    return { ok: true, count };
  } catch {
    return { ok: false, count: 0, error: 'Não foi possível ler esse JSON.' };
  }
}

export function clearAllH2hStats(): void {
  localStorage.removeItem(STATS_KEY);
}

export function getWalletBalance(): number {
  const raw = localStorage.getItem(WALLET_KEY);
  if (raw === null) {
    localStorage.setItem(WALLET_KEY, String(INITIAL_WALLET_COINS));
    return INITIAL_WALLET_COINS;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return INITIAL_WALLET_COINS;
  return Math.floor(n);
}

export function setWalletBalance(amount: number): number {
  const safe = Math.max(0, Math.floor(amount));
  localStorage.setItem(WALLET_KEY, String(safe));
  return safe;
}
