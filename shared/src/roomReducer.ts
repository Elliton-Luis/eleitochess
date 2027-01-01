import { getTurnFromFen, tryApplyMove } from './chessEngine.js';
import {
  CLASSIC_FEN,
  generateChess960Fen,
  getModePreset,
  KOTH_CENTER_SQUARES,
  validateCustomFen,
} from './modes.js';
import { timingSafeEqualStr } from './roomCode.js';
import {
  computeRemainingMs,
  createInitialClock,
  DEFAULT_TIME_CONTROL,
  sanitizeTimeControl,
} from './timeControl.js';
import type {
  BetSettlement,
  Color,
  GameEndReason,
  GameModeId,
  MoveRecord,
  PieceSymbol,
  PublicRoomState,
  PublicSeat,
  RoomState,
  SeatRecord,
  TimeControlConfig,
} from './types.js';

export const MAX_ROOM_CAPACITY = 6; // Máximo 6 pessoas na sala (1v1 + 4 assistindo, ou Squad 3v3!)
export const MAX_SPECTATORS = 4;
export const MAX_TEAM_SIZE = 3; // Até 3 jogadores por time no modo Revezamento (3v3 = 6 pessoas)
export const MAX_BET_OPEN_PLY = 4; // Apostas abertas até o fim do 2º lance completo (4 plies)
export const MIN_BET_AMOUNT = 10;
export const MAX_BET_AMOUNT = 100_000;
export const TIME_GIFT_MS = 15_000;
export const TIME_GIFT_COOLDOWN_MS = 10_000;
export const MAX_TIME_GIFTS_PER_MATCH = 4;

function ensureTeamState(state: RoomState): {
  teamSeats: { w: SeatRecord[]; b: SeatRecord[] };
  teamTurnIndex: { w: number; b: number };
} {
  if (!state.teamSeats) {
    state.teamSeats = {
      w: state.seats.w ? [state.seats.w] : [],
      b: state.seats.b ? [state.seats.b] : [],
    };
  }
  if (!state.teamTurnIndex) {
    state.teamTurnIndex = { w: 0, b: 0 };
  }
  return { teamSeats: state.teamSeats, teamTurnIndex: state.teamTurnIndex };
}

function syncPrimarySeats(state: RoomState): void {
  const { teamSeats, teamTurnIndex } = ensureTeamState(state);
  for (const c of ['w', 'b'] as const) {
    const list = teamSeats[c];
    if (list.length === 0) {
      state.seats[c] = null;
      teamTurnIndex[c] = 0;
    } else {
      const idx = ((teamTurnIndex[c] % list.length) + list.length) % list.length;
      teamTurnIndex[c] = idx;
      state.seats[c] = list[idx];
    }
  }
}

export function getActiveTurnClientId(state: RoomState): string | null {
  const { teamSeats, teamTurnIndex } = ensureTeamState(state);
  const roster = teamSeats[state.turn];
  if (roster.length === 0) return state.seats[state.turn]?.clientId ?? null;
  const idx = ((teamTurnIndex[state.turn] % roster.length) + roster.length) % roster.length;
  const active = roster[idx];
  if (active.connected) return active.clientId;
  // Fallback to first connected teammate so disconnect never freezes the relay!
  const connectedTeammate = roster.find((m) => m.connected);
  return connectedTeammate ? connectedTeammate.clientId : active.clientId;
}

function toPublicSeat(s: SeatRecord): PublicSeat {
  return {
    clientId: s.clientId,
    name: s.name,
    ready: s.ready,
    connected: s.connected,
    latencyMs: s.latencyMs ?? null,
  };
}

export function createRoomState(
  roomId: string,
  roomName: string,
  nowMs: number,
  passwordHash: string | null = null
): RoomState {
  const cleanName = roomName.trim().slice(0, 48) || 'Mesa EleitoChess';
  return {
    roomId,
    roomName: cleanName,
    passwordHash,
    status: 'lobby',
    config: {
      timeControl: { ...DEFAULT_TIME_CONTROL },
      modeId: 'classic',
      startFen: CLASSIC_FEN,
      kingOfTable: false,
      teamRelay: false,
    },
    seats: { w: null, b: null },
    teamSeats: { w: [], b: [] },
    teamTurnIndex: { w: 0, b: 0 },
    spectators: {},
    fen: CLASSIC_FEN,
    turn: 'w',
    moves: [],
    clock: createInitialClock(DEFAULT_TIME_CONTROL),
    drawOfferBy: null,
    takebackOfferBy: null,
    assistVotes: { w: false, b: false },
    timeGifts: {
      w: { count: 0, lastAt: 0 },
      b: { count: 0, lastAt: 0 },
    },
    rematchVotes: { w: false, b: false },
    bets: {},
    lastSettlements: [],
    result: null,
    createdAt: nowMs,
  };
}

export function verifyRoomAccess(
  state: RoomState,
  providedPasswordHash: string | null,
  playerTokenHash: string
): boolean {
  if (!state.passwordHash) return true;
  // Already-seated players (including Squad Relay teammates) reconnecting with their valid token can re-enter smoothly
  const { teamSeats } = ensureTeamState(state);
  if (
    playerTokenHash &&
    ([...teamSeats.w, ...teamSeats.b].some((s) => timingSafeEqualStr(s.tokenHash, playerTokenHash)))
  ) {
    return true;
  }
  if (!providedPasswordHash) return false;
  return timingSafeEqualStr(state.passwordHash, providedPasswordHash);
}

export function toPublicRoomState(state: RoomState, nowMs: number): PublicRoomState {
  syncPrimarySeats(state);
  const { teamSeats, teamTurnIndex } = ensureTeamState(state);
  return {
    roomId: state.roomId,
    roomName: state.roomName,
    hasPassword: Boolean(state.passwordHash),
    status: state.status,
    config: state.config,
    seats: {
      w: state.seats.w ? toPublicSeat(state.seats.w) : null,
      b: state.seats.b ? toPublicSeat(state.seats.b) : null,
    },
    teamSeats: {
      w: teamSeats.w.map(toPublicSeat),
      b: teamSeats.b.map(toPublicSeat),
    },
    teamTurnIndex: { ...teamTurnIndex },
    activeTurnClientId: getActiveTurnClientId(state),
    spectators: Object.values(state.spectators),
    fen: state.fen,
    turn: state.turn,
    moves: state.moves,
    clock: state.clock,
    drawOfferBy: state.drawOfferBy,
    takebackOfferBy: state.takebackOfferBy,
    assistVotes: state.assistVotes ?? { w: false, b: false },
    assistActive: Boolean(state.assistVotes?.w && state.assistVotes?.b),
    timeGiftsRemaining: {
      w: Math.max(0, MAX_TIME_GIFTS_PER_MATCH - (state.timeGifts?.w.count ?? 0)),
      b: Math.max(0, MAX_TIME_GIFTS_PER_MATCH - (state.timeGifts?.b.count ?? 0)),
    },
    rematchVotes: state.rematchVotes,
    bets: Object.values(state.bets),
    lastSettlements: state.lastSettlements,
    result: state.result,
    serverNow: nowMs,
  };
}

export function getClientSeat(state: RoomState, clientId: string): Color | null {
  const { teamSeats } = ensureTeamState(state);
  if (teamSeats.w.some((s) => s.clientId === clientId)) return 'w';
  if (teamSeats.b.some((s) => s.clientId === clientId)) return 'b';
  if (state.seats.w?.clientId === clientId) return 'w';
  if (state.seats.b?.clientId === clientId) return 'b';
  return null;
}

export function countRoomParticipants(state: RoomState): {
  players: number;
  spectators: number;
  total: number;
} {
  const { teamSeats } = ensureTeamState(state);
  const players = teamSeats.w.length + teamSeats.b.length;
  const spectators = Object.keys(state.spectators).length;
  return { players, spectators, total: players + spectators };
}

export function addOrReconnectClient(
  state: RoomState,
  clientId: string,
  name: string,
  tokenHash: string
): { ok: boolean; seat: Color | null; error?: string } {
  const cleanName = name.trim().slice(0, 24) || 'Jogador';
  const { teamSeats } = ensureTeamState(state);

  // Reclaim seat if same tokenHash reconnects after F5 (works for both 1v1 and Squad 3v3!)
  for (const color of ['w', 'b'] as const) {
    const match = teamSeats[color].find((s) => tokenHash && s.tokenHash === tokenHash);
    if (match) {
      match.clientId = clientId;
      match.name = cleanName;
      match.connected = true;
      delete state.spectators[clientId];
      syncPrimarySeats(state);
      return { ok: true, seat: color };
    }
  }

  // Already present as spectator -> update name smoothly
  if (state.spectators[clientId]) {
    state.spectators[clientId].name = cleanName;
    return { ok: true, seat: null };
  }

  // Strict capacity limit: max 6 people in the room
  const counts = countRoomParticipants(state);
  if (counts.total >= MAX_ROOM_CAPACITY) {
    return {
      ok: false,
      seat: null,
      error: state.config.teamRelay
        ? `Sala lotada! Máximo de ${MAX_ROOM_CAPACITY} pessoas (até 3v3 no Revezamento).`
        : `Sala lotada! Máximo de ${MAX_ROOM_CAPACITY} pessoas (2 jogando e ${MAX_SPECTATORS} assistindo).`,
    };
  }
  if (!state.config.teamRelay && counts.players === 2 && counts.spectators >= MAX_SPECTATORS) {
    return {
      ok: false,
      seat: null,
      error: `Arquibancada lotada! Máximo de ${MAX_SPECTATORS} espectadores por sala.`,
    };
  }

  // Otherwise enter as spectator (anti-error: never sits automatically!)
  state.spectators[clientId] = {
    clientId,
    name: cleanName,
    cheeringFor: null,
  };
  return { ok: true, seat: null };
}

/**
 * Updates a seated player's reported one-way latency (ms).
 * Returns true if the sender is seated and the value changed.
 */
export function updateSeatLatency(
  state: RoomState,
  clientId: string,
  latencyMs: number
): boolean {
  const { teamSeats } = ensureTeamState(state);
  const seat =
    teamSeats.w.find((s) => s.clientId === clientId) ??
    teamSeats.b.find((s) => s.clientId === clientId);
  if (!seat) return false;
  if (!Number.isFinite(latencyMs)) return false;
  const clamped = Math.max(1, Math.min(9999, Math.round(latencyMs)));
  if (seat.latencyMs === clamped) return false;
  seat.latencyMs = clamped;
  return true;
}

export function disconnectClient(state: RoomState, clientId: string): void {
  const { teamSeats, teamTurnIndex } = ensureTeamState(state);
  const seatColor = getClientSeat(state, clientId);
  if (seatColor) {
    const roster = teamSeats[seatColor];
    const idx = roster.findIndex((s) => s.clientId === clientId);
    if (idx !== -1) {
      if (state.status === 'playing') {
        roster[idx].connected = false;
        roster[idx].latencyMs = null;
        // If active relay player disconnected, skip cleanly forward to the next connected teammate in order!
        if (teamTurnIndex[seatColor] === idx && roster.length > 1) {
          for (let step = 1; step < roster.length; step++) {
            const cand = (idx + step) % roster.length;
            if (roster[cand].connected) {
              teamTurnIndex[seatColor] = cand;
              break;
            }
          }
        }
      } else {
        roster.splice(idx, 1);
        state.rematchVotes[seatColor] = false;
      }
      syncPrimarySeats(state);
    }
    return;
  }
  delete state.spectators[clientId];
}

export function sitOnChair(
  state: RoomState,
  clientId: string,
  name: string,
  tokenHash: string,
  color: Color
): { ok: boolean; error?: string } {
  if (state.status === 'playing') {
    return { ok: false, error: 'Não é possível trocar de cadeira com a partida em andamento.' };
  }
  const { teamSeats } = ensureTeamState(state);
  const maxPerSide = state.config.teamRelay ? MAX_TEAM_SIZE : 1;
  const currentSeat = getClientSeat(state, clientId);
  if (currentSeat === color) {
    return { ok: true };
  }
  if (teamSeats[color].length >= maxPerSide) {
    return {
      ok: false,
      error: state.config.teamRelay
        ? `Este time já está completo (${MAX_TEAM_SIZE}/${MAX_TEAM_SIZE} jogadores).`
        : 'Essa cadeira já está ocupada.',
    };
  }

  // Leave previous chair/team if switching sides
  if (currentSeat) {
    teamSeats[currentSeat] = teamSeats[currentSeat].filter((s) => s.clientId !== clientId);
  }
  delete state.spectators[clientId];
  // Remove any spectator bet made by this client if they decide to play!
  delete state.bets[clientId];

  teamSeats[color].push({
    clientId,
    name: name.trim().slice(0, 24) || 'Jogador',
    tokenHash,
    ready: false,
    connected: true,
  });
  syncPrimarySeats(state);

  if (state.status === 'finished') {
    resetToLobby(state);
  }

  return { ok: true };
}

export function standFromChair(state: RoomState, clientId: string): { ok: boolean; error?: string } {
  if (state.status === 'playing') {
    return { ok: false, error: 'Abandone a partida antes de levantar da cadeira.' };
  }
  const { teamSeats } = ensureTeamState(state);
  const seatColor = getClientSeat(state, clientId);
  if (!seatColor) return { ok: true };

  const idx = teamSeats[seatColor].findIndex((s) => s.clientId === clientId);
  if (idx === -1) return { ok: true };
  const [removed] = teamSeats[seatColor].splice(idx, 1);
  syncPrimarySeats(state);
  state.rematchVotes = { w: false, b: false };
  state.spectators[clientId] = {
    clientId,
    name: removed.name,
    cheeringFor: null,
  };
  return { ok: true };
}

export function updateRoomConfig(
  state: RoomState,
  clientId: string,
  patch: {
    timeControl?: Partial<TimeControlConfig>;
    modeId?: GameModeId;
    customFen?: string;
    kingOfTable?: boolean;
    teamRelay?: boolean;
  }
): { ok: boolean; error?: string } {
  if (state.status === 'playing') {
    return { ok: false, error: 'Não dá para mudar o modo ou relógio durante a partida.' };
  }
  const { teamSeats } = ensureTeamState(state);
  // Only seated players (or anyone if both chairs are empty) can adjust config
  const hasAnySeated = teamSeats.w.length > 0 || teamSeats.b.length > 0;
  if (hasAnySeated && !getClientSeat(state, clientId)) {
    return { ok: false, error: 'Apenas quem está sentado na mesa pode alterar as regras.' };
  }

  if (patch.timeControl) {
    state.config.timeControl = sanitizeTimeControl(patch.timeControl);
  }

  if (typeof patch.kingOfTable === 'boolean') {
    state.config.kingOfTable = patch.kingOfTable;
  }

  if (typeof patch.teamRelay === 'boolean') {
    state.config.teamRelay = patch.teamRelay;
    if (!patch.teamRelay) {
      // Switching back to 1v1: move extra teammates gracefully back to spectators
      for (const c of ['w', 'b'] as const) {
        while (teamSeats[c].length > 1) {
          const extra = teamSeats[c].pop()!;
          state.spectators[extra.clientId] = {
            clientId: extra.clientId,
            name: extra.name,
            cheeringFor: null,
          };
        }
      }
      syncPrimarySeats(state);
    }
  }

  if (patch.modeId) {
    if (patch.modeId === 'custom') {
      const check = validateCustomFen(patch.customFen ?? '');
      if (!check.valid || !check.normalizedFen) {
        return { ok: false, error: check.error || 'FEN customizada inválida.' };
      }
      state.config.modeId = 'custom';
      state.config.startFen = check.normalizedFen;
    } else if (patch.modeId === 'chess960') {
      state.config.modeId = 'chess960';
      state.config.startFen = generateChess960Fen();
    } else {
      const preset = getModePreset(patch.modeId);
      state.config.modeId = preset.id;
      state.config.startFen = preset.fen;
    }
  }

  // Anti-error safety: changing rules ALWAYS un-readies all players so nobody starts by surprise!
  for (const s of [...teamSeats.w, ...teamSeats.b]) s.ready = false;
  syncPrimarySeats(state);
  resetToLobby(state);

  return { ok: true };
}

export function setSeatReady(
  state: RoomState,
  clientId: string,
  ready: boolean,
  nowMs: number
): { ok: boolean; started: boolean; error?: string } {
  if (state.status === 'playing') {
    return { ok: false, started: false, error: 'A partida já começou.' };
  }
  const { teamSeats } = ensureTeamState(state);
  const color = getClientSeat(state, clientId);
  if (!color) {
    return { ok: false, started: false, error: 'Sente em uma cadeira primeiro.' };
  }
  if (state.status === 'finished') {
    resetToLobby(state);
  }

  const member = teamSeats[color].find((s) => s.clientId === clientId);
  if (member) member.ready = ready;
  syncPrimarySeats(state);

  const whiteReady = teamSeats.w.length > 0 && teamSeats.w.every((s) => s.ready);
  const blackReady = teamSeats.b.length > 0 && teamSeats.b.every((s) => s.ready);

  if (whiteReady && blackReady) {
    startMatch(state, nowMs);
    return { ok: true, started: true };
  }

  return { ok: true, started: false };
}

function resetToLobby(state: RoomState): void {
  state.status = 'lobby';
  state.fen = state.config.startFen;
  state.turn = getTurnFromFen(state.config.startFen);
  state.moves = [];
  state.clock = createInitialClock(state.config.timeControl);
  state.drawOfferBy = null;
  state.takebackOfferBy = null;
  state.assistVotes = { w: false, b: false };
  state.timeGifts = {
    w: { count: 0, lastAt: 0 },
    b: { count: 0, lastAt: 0 },
  };
  state.rematchVotes = { w: false, b: false };
  state.result = null;
}

function startMatch(state: RoomState, nowMs: number): void {
  if (state.config.modeId === 'chess960' && state.moves.length > 0) {
    // Fresh randomized layout on rematch in Chess960!
    state.config.startFen = generateChess960Fen();
  }
  const { teamTurnIndex } = ensureTeamState(state);
  teamTurnIndex.w = 0;
  teamTurnIndex.b = 0;
  syncPrimarySeats(state);

  state.status = 'playing';
  state.fen = state.config.startFen;
  state.turn = getTurnFromFen(state.config.startFen);
  state.moves = [];
  state.drawOfferBy = null;
  state.takebackOfferBy = null;
  state.assistVotes = { w: false, b: false };
  state.timeGifts = {
    w: { count: 0, lastAt: 0 },
    b: { count: 0, lastAt: 0 },
  };
  state.rematchVotes = { w: false, b: false };
  state.result = null;
  state.lastSettlements = [];
  state.clock = createInitialClock(state.config.timeControl);
  if (!state.config.timeControl.unlimited) {
    state.clock.running = true;
    state.clock.turnStartedAt = nowMs;
  }
}

function settleBets(state: RoomState, winner: Color | 'draw'): BetSettlement[] {
  const entries = Object.values(state.bets);
  if (entries.length === 0) return [];

  if (winner === 'draw') {
    // Refund everyone on draw
    return entries.map((b) => ({
      clientId: b.clientId,
      side: b.side,
      staked: b.amount,
      payout: b.amount,
      net: 0,
    }));
  }

  const totalPool = entries.reduce((sum, b) => sum + b.amount, 0);
  const winningPool = entries
    .filter((b) => b.side === winner)
    .reduce((sum, b) => sum + b.amount, 0);

  return entries.map((b) => {
    if (b.side !== winner) {
      return {
        clientId: b.clientId,
        side: b.side,
        staked: b.amount,
        payout: 0,
        net: -b.amount,
      };
    }
    // If nobody bet on the losing side, reward a 1.5x house bonus so cheering/betting is always fun!
    const payout =
      winningPool === totalPool
        ? Math.round(b.amount * 1.5)
        : Math.round((b.amount / winningPool) * totalPool);
    return {
      clientId: b.clientId,
      side: b.side,
      staked: b.amount,
      payout,
      net: payout - b.amount,
    };
  });
}

function finishMatch(
  state: RoomState,
  winner: Color | 'draw',
  reason: GameEndReason,
  nowMs: number
): void {
  state.status = 'finished';
  state.clock.running = false;
  state.clock.turnStartedAt = null;
  state.drawOfferBy = null;
  state.takebackOfferBy = null;
  const { teamSeats } = ensureTeamState(state);
  for (const s of [...teamSeats.w, ...teamSeats.b]) s.ready = false;
  state.result = { winner, reason, finishedAt: nowMs };
  state.lastSettlements = settleBets(state, winner);
  state.bets = {};

  // Optional "Rei da Mesa" (Winner Stays) — applies in 1v1 mode
  if (state.config.kingOfTable && !state.config.teamRelay && winner !== 'draw') {
    const loserColor: Color = winner === 'w' ? 'b' : 'w';
    const nextChallenger = Object.values(state.spectators)[0];
    const loserSeat = teamSeats[loserColor][0];
    if (nextChallenger && loserSeat) {
      delete state.spectators[nextChallenger.clientId];
      teamSeats[loserColor] = [
        {
          clientId: nextChallenger.clientId,
          name: nextChallenger.name,
          tokenHash: '',
          ready: false,
          connected: true,
          latencyMs: null,
        },
      ];
      // Move loser to the back of the spectator queue
      state.spectators[loserSeat.clientId] = {
        clientId: loserSeat.clientId,
        name: loserSeat.name,
        cheeringFor: null,
      };
      syncPrimarySeats(state);
    }
  }
}

export function checkClockTimeout(state: RoomState, nowMs: number): boolean {
  if (state.status !== 'playing' || state.config.timeControl.unlimited || !state.clock.running) {
    return false;
  }
  const rem = computeRemainingMs(state.clock, state.turn, nowMs);
  if (state.turn === 'w' && rem.whiteMs <= 0) {
    state.clock.whiteMs = 0;
    finishMatch(state, 'b', 'timeout', nowMs);
    return true;
  }
  if (state.turn === 'b' && rem.blackMs <= 0) {
    state.clock.blackMs = 0;
    finishMatch(state, 'w', 'timeout', nowMs);
    return true;
  }
  return false;
}

export function applyPlayerMove(
  state: RoomState,
  clientId: string,
  from: string,
  to: string,
  promotion: Exclude<PieceSymbol, 'p' | 'k'> | undefined,
  nowMs: number
): { ok: boolean; error?: string; finished?: boolean; move?: MoveRecord } {
  if (state.status !== 'playing') {
    return { ok: false, error: 'A partida não está em andamento.' };
  }

  if (checkClockTimeout(state, nowMs)) {
    return { ok: false, error: 'Tempo esgotado!', finished: true };
  }

  const seatColor = getClientSeat(state, clientId);
  if (!seatColor) {
    return { ok: false, error: 'Espectadores não podem mover peças.' };
  }
  if (seatColor !== state.turn) {
    return { ok: false, error: 'Não é a sua vez.' };
  }

  const activeClientId = getActiveTurnClientId(state);
  if (activeClientId && clientId !== activeClientId) {
    const { teamSeats } = ensureTeamState(state);
    const activeTeammate = teamSeats[seatColor].find((s) => s.clientId === activeClientId);
    return {
      ok: false,
      error: activeTeammate
        ? `Revezamento: agora é a vez de ${activeTeammate.name} jogar!`
        : 'Aguarde sua vez no revezamento do time!',
    };
  }

  const applied = tryApplyMove(state.fen, from, to, promotion);
  if (!applied) {
    return { ok: false, error: 'Lance ilegal.' };
  }

  // Update clock: either per-move shot clock (resets to initialMs on every turn!) or standard chess clock
  if (!state.config.timeControl.unlimited) {
    if (state.config.timeControl.perMove) {
      state.clock.whiteMs = state.config.timeControl.initialMs;
      state.clock.blackMs = state.config.timeControl.initialMs;
    } else {
      const rem = computeRemainingMs(state.clock, seatColor, nowMs);
      state.clock.whiteMs = rem.whiteMs;
      state.clock.blackMs = rem.blackMs;
      if (seatColor === 'w') {
        state.clock.whiteMs += state.config.timeControl.incrementMs;
      } else {
        state.clock.blackMs += state.config.timeControl.incrementMs;
      }
    }
    state.clock.turnStartedAt = nowMs;
  }

  // Advance Squad Relay rotation to the next connected teammate on the side that just moved!
  const { teamSeats, teamTurnIndex } = ensureTeamState(state);
  const movedRoster = teamSeats[seatColor];
  if (movedRoster.length > 1) {
    const curIdx = teamTurnIndex[seatColor];
    let nextIdx = (curIdx + 1) % movedRoster.length;
    for (let step = 1; step <= movedRoster.length; step++) {
      const cand = (curIdx + step) % movedRoster.length;
      if (movedRoster[cand].connected) {
        nextIdx = cand;
        break;
      }
    }
    teamTurnIndex[seatColor] = nextIdx;
    syncPrimarySeats(state);
  }

  state.fen = applied.fenAfter;
  state.turn = getTurnFromFen(applied.fenAfter);
  state.drawOfferBy = null;
  state.takebackOfferBy = null;

  const moveRecord: MoveRecord = {
    ply: state.moves.length + 1,
    from: applied.from,
    to: applied.to,
    san: applied.san,
    color: applied.color,
    piece: applied.piece,
    captured: applied.captured,
    promotion: applied.promotion,
    fenAfter: applied.fenAfter,
    timestamp: nowMs,
  };
  state.moves.push(moveRecord);

  // King of the Hill win condition: moving King onto center d4/e4/d5/e5 wins!
  if (
    state.config.modeId === 'king-of-the-hill' &&
    applied.piece === 'k' &&
    KOTH_CENTER_SQUARES.has(applied.to)
  ) {
    finishMatch(state, applied.color, 'king-of-the-hill', nowMs);
    return { ok: true, finished: true, move: moveRecord };
  }

  if (applied.gameEnd) {
    finishMatch(state, applied.gameEnd.winner, applied.gameEnd.reason, nowMs);
    return { ok: true, finished: true, move: moveRecord };
  }

  // Real Threefold Repetition check across full move history (board + turn + castling + ep)
  if (isThreefoldInHistory(state.config.startFen, state.moves)) {
    finishMatch(state, 'draw', 'threefold', nowMs);
    return { ok: true, finished: true, move: moveRecord };
  }

  return { ok: true, finished: false, move: moveRecord };
}

function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

function isThreefoldInHistory(startFen: string, moves: MoveRecord[]): boolean {
  if (moves.length < 4) return false;
  const latestKey = positionKey(moves[moves.length - 1].fenAfter);
  let count = positionKey(startFen) === latestKey ? 1 : 0;
  for (const m of moves) {
    if (positionKey(m.fenAfter) === latestKey) count++;
    if (count >= 3) return true;
  }
  return false;
}

export function offerOrAcceptTakeback(
  state: RoomState,
  clientId: string,
  nowMs: number
): { ok: boolean; accepted: boolean; error?: string } {
  if (state.status !== 'playing') {
    return { ok: false, accepted: false, error: 'Nenhuma partida em andamento.' };
  }
  const seatColor = getClientSeat(state, clientId);
  if (!seatColor) {
    return { ok: false, accepted: false, error: 'Apenas jogadores podem pedir volta de lance.' };
  }
  if (state.moves.length === 0) {
    return { ok: false, accepted: false, error: 'Ainda não há nenhum lance para voltar.' };
  }

  if (state.takebackOfferBy && state.takebackOfferBy !== seatColor) {
    state.moves.pop();
    const prevFen =
      state.moves.length > 0
        ? state.moves[state.moves.length - 1].fenAfter
        : state.config.startFen;
    state.fen = prevFen;
    state.turn = getTurnFromFen(prevFen);
    state.takebackOfferBy = null;
    state.drawOfferBy = null;
    if (!state.config.timeControl.unlimited && state.clock.running) {
      state.clock.turnStartedAt = nowMs;
    }
    return { ok: true, accepted: true };
  }

  state.takebackOfferBy = seatColor;
  return { ok: true, accepted: false };
}

/**
 * Friendly +15s time gift to opponent with built-in safe lock (10s cooldown & max 4 gifts/match).
 */
export function giveTimeToOpponent(
  state: RoomState,
  clientId: string,
  nowMs: number
): { ok: boolean; giverName?: string; receiverName?: string; error?: string } {
  if (state.status !== 'playing') {
    return { ok: false, error: 'Só é possível dar +15s durante uma partida ativa.' };
  }
  if (state.config.timeControl.unlimited) {
    return { ok: false, error: 'Esta partida está sem relógio.' };
  }
  const seatColor = getClientSeat(state, clientId);
  if (!seatColor) {
    return { ok: false, error: 'Apenas jogadores na mesa podem dar +15s.' };
  }
  if (!state.timeGifts) {
    state.timeGifts = { w: { count: 0, lastAt: 0 }, b: { count: 0, lastAt: 0 } };
  }
  const tracker = state.timeGifts[seatColor];
  if (tracker.count >= MAX_TIME_GIFTS_PER_MATCH) {
    return {
      ok: false,
      error: `Limite de ${MAX_TIME_GIFTS_PER_MATCH} bônus de +15s nesta partida atingido.`,
    };
  }
  if (tracker.lastAt > 0 && nowMs - tracker.lastAt < TIME_GIFT_COOLDOWN_MS) {
    const waitSec = Math.ceil((TIME_GIFT_COOLDOWN_MS - (nowMs - tracker.lastAt)) / 1000);
    return {
      ok: false,
      error: `Trava de segurança: aguarde ${waitSec}s para dar +15s novamente.`,
    };
  }

  const oppColor: Color = seatColor === 'w' ? 'b' : 'w';
  if (oppColor === 'w') {
    state.clock.whiteMs += TIME_GIFT_MS;
  } else {
    state.clock.blackMs += TIME_GIFT_MS;
  }
  tracker.count += 1;
  tracker.lastAt = nowMs;

  return {
    ok: true,
    giverName: state.seats[seatColor]?.name,
    receiverName: state.seats[oppColor]?.name,
  };
}

/**
 * Mutual 2/2 opt-in for live Assisted Training (Eval Bar + Red Worst Move arrow).
 * - OFF by default.
 * - Becomes active ONLY when BOTH White and Black approve (`enabled: true`).
 * - Either player disabling it (`enabled: false`) immediately turns it OFF for both!
 */
export function toggleAssistedTraining(
  state: RoomState,
  clientId: string,
  enabled: boolean
): { ok: boolean; active: boolean; error?: string } {
  const seatColor = getClientSeat(state, clientId);
  if (!seatColor) {
    return {
      ok: false,
      active: Boolean(state.assistVotes?.w && state.assistVotes?.b),
      error: 'Apenas jogadores na mesa podem aprovar o Modo Treino.',
    };
  }
  if (!state.assistVotes) {
    state.assistVotes = { w: false, b: false };
  }
  if (!enabled) {
    state.assistVotes = { w: false, b: false };
    return { ok: true, active: false };
  }
  state.assistVotes[seatColor] = true;
  return {
    ok: true,
    active: Boolean(state.assistVotes.w && state.assistVotes.b),
  };
}

export function resignMatch(
  state: RoomState,
  clientId: string,
  nowMs: number
): { ok: boolean; error?: string } {
  if (state.status !== 'playing') {
    return { ok: false, error: 'Nenhuma partida em andamento.' };
  }
  const seatColor = getClientSeat(state, clientId);
  if (!seatColor) {
    return { ok: false, error: 'Apenas jogadores podem desistir.' };
  }
  const winner: Color = seatColor === 'w' ? 'b' : 'w';
  finishMatch(state, winner, 'resign', nowMs);
  return { ok: true };
}

export function offerOrAcceptDraw(
  state: RoomState,
  clientId: string,
  nowMs: number
): { ok: boolean; accepted: boolean; error?: string } {
  if (state.status !== 'playing') {
    return { ok: false, accepted: false, error: 'Nenhuma partida em andamento.' };
  }
  const seatColor = getClientSeat(state, clientId);
  if (!seatColor) {
    return { ok: false, accepted: false, error: 'Apenas jogadores podem propor empate.' };
  }
  if (state.drawOfferBy && state.drawOfferBy !== seatColor) {
    finishMatch(state, 'draw', 'draw-agreement', nowMs);
    return { ok: true, accepted: true };
  }
  state.drawOfferBy = seatColor;
  return { ok: true, accepted: false };
}

export function requestRematch(
  state: RoomState,
  clientId: string,
  swapSides: boolean,
  nowMs: number
): { ok: boolean; started: boolean; error?: string } {
  if (state.status !== 'finished') {
    return { ok: false, started: false, error: 'A partida ainda não acabou.' };
  }
  const seatColor = getClientSeat(state, clientId);
  if (!seatColor) {
    return { ok: false, started: false, error: 'Apenas jogadores podem pedir revanche.' };
  }
  if (!state.seats.w || !state.seats.b) {
    return { ok: false, started: false, error: 'Falta o outro jogador sentado.' };
  }

  state.rematchVotes[seatColor] = true;

  if (state.rematchVotes.w && state.rematchVotes.b) {
    const { teamSeats } = ensureTeamState(state);
    if (swapSides) {
      const prevW = teamSeats.w;
      teamSeats.w = teamSeats.b;
      teamSeats.b = prevW;
      syncPrimarySeats(state);
    }
    startMatch(state, nowMs);
    return { ok: true, started: true };
  }

  return { ok: true, started: false };
}

export function placeSpectatorBet(
  state: RoomState,
  clientId: string,
  side: Color,
  rawAmount: number
): { ok: boolean; error?: string } {
  if (getClientSeat(state, clientId)) {
    return { ok: false, error: 'Jogadores na mesa não podem apostar na própria partida.' };
  }
  const spectator = state.spectators[clientId];
  if (!spectator) {
    return { ok: false, error: 'Espectador não encontrado.' };
  }
  if (state.status === 'finished') {
    return { ok: false, error: 'A partida já terminou.' };
  }
  if (state.status === 'playing' && state.moves.length >= MAX_BET_OPEN_PLY) {
    return { ok: false, error: 'Apostas encerradas após o 2º lance!' };
  }
  const amount = Math.round(rawAmount);
  if (!Number.isFinite(amount) || amount < MIN_BET_AMOUNT || amount > MAX_BET_AMOUNT) {
    return { ok: false, error: `Aposta deve ficar entre ${MIN_BET_AMOUNT} e ${MAX_BET_AMOUNT} moedas.` };
  }

  state.bets[clientId] = {
    clientId,
    name: spectator.name,
    side,
    amount,
  };
  spectator.cheeringFor = side;
  return { ok: true };
}

export function setSpectatorCheer(
  state: RoomState,
  clientId: string,
  side: Color | null
): { ok: boolean } {
  const spectator = state.spectators[clientId];
  if (!spectator) return { ok: false };
  spectator.cheeringFor = side;
  return { ok: true };
}
