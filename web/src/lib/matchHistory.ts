import type { Color, GameEndReason, GameModeId, MoveRecord } from '@eleitochess/shared';

export interface StoredMatchMove {
  from: string;
  to: string;
  san: string;
  fenAfter: string;
}

export interface StoredMatch {
  id: string;
  roomId: string;
  roomName: string;
  playedAt: number;
  whiteName: string;
  blackName: string;
  myColor: Color | null;
  winner: Color | 'draw';
  reason: GameEndReason;
  modeId: GameModeId;
  timeLabel: string;
  startFen: string;
  moves: StoredMatchMove[];
}

const HISTORY_KEY = 'eleitochess_match_history_v1';
const MAX_HISTORY_ITEMS = 60;

export function loadMatchHistory(): StoredMatch[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredMatch[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMatchToHistory(entry: Omit<StoredMatch, 'moves'> & { moves: MoveRecord[] }): StoredMatch[] {
  const existing = loadMatchHistory();
  if (existing.some((m) => m.id === entry.id)) return existing;

  const compact: StoredMatch = {
    ...entry,
    moves: entry.moves.map((m) => ({
      from: m.from,
      to: m.to,
      san: m.san,
      fenAfter: m.fenAfter,
    })),
  };

  const next = [compact, ...existing].slice(0, MAX_HISTORY_ITEMS);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // If localStorage is tight, keep last 20 matches
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next.slice(0, 20)));
  }
  return next;
}

export function deleteMatchFromHistory(id: string): StoredMatch[] {
  const next = loadMatchHistory().filter((m) => m.id !== id);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function clearMatchHistory(): void {
  localStorage.removeItem(HISTORY_KEY);
}

export function formatMatchPgn(match: StoredMatch): string {
  const resultTag =
    match.winner === 'w' ? '1-0' : match.winner === 'b' ? '0-1' : '1/2-1/2';
  const date = new Date(match.playedAt).toISOString().slice(0, 10).replace(/-/g, '.');
  const headers = [
    `[Event "EleitoChess - ${match.roomName}"]`,
    `[Date "${date}"]`,
    `[White "${match.whiteName}"]`,
    `[Black "${match.blackName}"]`,
    `[Result "${resultTag}"]`,
    `[TimeControl "${match.timeLabel}"]`,
  ];
  if (match.modeId !== 'classic') {
    headers.push(`[SetUp "1"]`);
    headers.push(`[FEN "${match.startFen}"]`);
  }

  const moveTokens: string[] = [];
  for (let i = 0; i < match.moves.length; i += 2) {
    const num = Math.floor(i / 2) + 1;
    const wSan = match.moves[i]?.san ?? '';
    const bSan = match.moves[i + 1]?.san;
    moveTokens.push(bSan ? `${num}. ${wSan} ${bSan}` : `${num}. ${wSan}`);
  }
  moveTokens.push(resultTag);

  return `${headers.join('\n')}\n\n${moveTokens.join(' ')}`;
}
