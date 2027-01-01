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
  RoomState,
  TimeControlConfig,
} from './types.js';

export const MAX_ROOM_CAPACITY = 6; // Máximo 6 pessoas na sala: 2 jogando + 4 assistindo
export const MAX_SPECTATORS = 4;
export const MAX_BET_OPEN_PLY = 4; // Apostas abertas até o fim do 2º lance completo (4 plies)
export const MIN_BET_AMOUNT = 10;
export const MAX_BET_AMOUNT = 100_000;
export const TIME_GIFT_MS = 15_000;
export const TIME_GIFT_COOLDOWN_MS = 10_000;
export const MAX_TIME_GIFTS_PER_MATCH = 4;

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
    },
    seats: { w: null, b: null },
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
  // Already-seated players reconnecting with their valid seat token can re-enter smoothly
  if (
    playerTokenHash &&
    ((state.seats.w && timingSafeEqualStr(state.seats.w.tokenHash, playerTokenHash)) ||
      (state.seats.b && timingSafeEqualStr(state.seats.b.tokenHash, playerTokenHash)))
  ) {
    return true;
  }
  if (!providedPasswordHash) return false;
  return timingSafeEqualStr(state.passwordHash, providedPasswordHash);
}

export function toPublicRoomState(state: RoomState, nowMs: number): PublicRoomState {
  return {
    roomId: state.roomId,
    roomName: state.roomName,
    hasPassword: Boolean(state.passwordHash),
    status: state.status,
    config: state.config,
    seats: {
      w: state.seats.w
        ? {
            clientId: state.seats.w.clientId,
            name: state.seats.w.name,
            ready: state.seats.w.ready,
            connected: state.seats.w.connected,
            latencyMs: state.seats.w.latencyMs ?? null,
          }
        : null,
      b: state.seats.b
        ? {
            clientId: state.seats.b.clientId,
            name: state.seats.b.name,
            ready: state.seats.b.ready,
            connected: state.seats.b.connected,
            latencyMs: state.seats.b.latencyMs ?? null,
          }
        : null,
    },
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
  if (state.seats.w?.clientId === clientId) return 'w';
  if (state.seats.b?.clientId === clientId) return 'b';
  return null;
}

export function countRoomParticipants(state: RoomState): {
  players: number;
  spectators: number;
  total: number;
} {
  const players = (state.seats.w ? 1 : 0) + (state.seats.b ? 1 : 0);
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

  // Reclaim seat if same tokenHash reconnects after F5 (always allowed even at max capacity)
  for (const color of ['w', 'b'] as const) {
    const seat = state.seats[color];
    if (seat && tokenHash && seat.tokenHash === tokenHash) {
      seat.clientId = clientId;
      seat.name = cleanName;
      seat.connected = true;
      delete state.spectators[clientId];
      return { ok: true, seat: color };
    }
  }

  // Already present as spectator -> update name smoothly
  if (state.spectators[clientId]) {
    state.spectators[clientId].name = cleanName;
    return { ok: true, seat: null };
  }

  // Strict capacity limit: max 6 people in the room (2 playing + 4 spectators)
  const counts = countRoomParticipants(state);
  if (counts.total >= MAX_ROOM_CAPACITY) {
    return {
      ok: false,
      seat: null,
      error: `Sala lotada! Máximo de ${MAX_ROOM_CAPACITY} pessoas (2 jogando e ${MAX_SPECTATORS} assistindo).`,
    };
  }
  if (counts.players === 2 && counts.spectators >= MAX_SPECTATORS) {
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
  const seatColor = getClientSeat(state, clientId);
  if (!seatColor) return false;
  const seat = state.seats[seatColor];
  if (!seat) return false;
  if (!Number.isFinite(latencyMs)) return false;
  const clamped = Math.max(1, Math.min(9999, Math.round(latencyMs)));
  if (seat.latencyMs === clamped) return false;
  seat.latencyMs = clamped;
  return true;
}

export function disconnectClient(state: RoomState, clientId: string): void {
  const seatColor = getClientSeat(state, clientId);
  if (seatColor) {
    const seat = state.seats[seatColor]!;
    if (state.status === 'playing') {
      // Keep seat reserved during an active game so they can reconnect
      seat.connected = false;
      seat.latencyMs = null;
    } else {
      // Free the chair in lobby/finished
      state.seats[seatColor] = null;
      state.rematchVotes[seatColor] = false;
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
  const currentSeat = getClientSeat(state, clientId);
  if (currentSeat === color) {
    return { ok: true };
  }
  if (state.seats[color] !== null) {
    return { ok: false, error: 'Essa cadeira já está ocupada.' };
  }

  // Leave previous chair if switching sides
  if (currentSeat) {
    state.seats[currentSeat] = null;
  }
  delete state.spectators[clientId];
  // Remove any spectator bet made by this client if they decide to play!
  delete state.bets[clientId];

  state.seats[color] = {
    clientId,
    name: name.trim().slice(0, 24) || 'Jogador',
    tokenHash,
    ready: false,
    connected: true,
  };

  if (state.status === 'finished') {
    resetToLobby(state);
  }

  return { ok: true };
}

export function standFromChair(state: RoomState, clientId: string): { ok: boolean; error?: string } {
  if (state.status === 'playing') {
    return { ok: false, error: 'Abandone a partida antes de levantar da cadeira.' };
  }
  const seatColor = getClientSeat(state, clientId);
  if (!seatColor) return { ok: true };

  const seat = state.seats[seatColor]!;
  state.seats[seatColor] = null;
  state.rematchVotes = { w: false, b: false };
  state.spectators[clientId] = {
    clientId,
    name: seat.name,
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
  }
): { ok: boolean; error?: string } {
  if (state.status === 'playing') {
    return { ok: false, error: 'Não dá para mudar o modo ou relógio durante a partida.' };
  }
  // Only seated players (or anyone if both chairs are empty) can adjust config
  const hasAnySeated = Boolean(state.seats.w || state.seats.b);
  if (hasAnySeated && !getClientSeat(state, clientId)) {
    return { ok: false, error: 'Apenas quem está sentado na mesa pode alterar as regras.' };
  }

  if (patch.timeControl) {
    state.config.timeControl = sanitizeTimeControl(patch.timeControl);
  }

  if (typeof patch.kingOfTable === 'boolean') {
    state.config.kingOfTable = patch.kingOfTable;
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

  // Anti-error safety: changing rules ALWAYS un-readies both players so nobody starts by surprise!
  if (state.seats.w) state.seats.w.ready = false;
  if (state.seats.b) state.seats.b.ready = false;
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
  const color = getClientSeat(state, clientId);
  if (!color) {
    return { ok: false, started: false, error: 'Sente em uma cadeira primeiro.' };
  }
  if (state.status === 'finished') {
    resetToLobby(state);
  }

  state.seats[color]!.ready = ready;

  if (state.seats.w?.ready && state.seats.b?.ready) {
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
  if (state.seats.w) state.seats.w.ready = false;
  if (state.seats.b) state.seats.b.ready = false;
  state.result = { winner, reason, finishedAt: nowMs };
  state.lastSettlements = settleBets(state, winner);
  state.bets = {};

  // Optional "Rei da Mesa" (Winner Stays): rotate loser out and next queued spectator in!
  if (state.config.kingOfTable && winner !== 'draw') {
    const loserColor: Color = winner === 'w' ? 'b' : 'w';
    const nextChallenger = Object.values(state.spectators)[0];
    const loserSeat = state.seats[loserColor];
    if (nextChallenger && loserSeat) {
      delete state.spectators[nextChallenger.clientId];
      state.seats[loserColor] = {
        clientId: nextChallenger.clientId,
        name: nextChallenger.name,
        tokenHash: '',
        ready: false,
        connected: true,
        latencyMs: null,
      };
      // Move loser to the back of the spectator queue
      state.spectators[loserSeat.clientId] = {
        clientId: loserSeat.clientId,
        name: loserSeat.name,
        cheeringFor: null,
      };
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

  const applied = tryApplyMove(state.fen, from, to, promotion);
  if (!applied) {
    return { ok: false, error: 'Lance ilegal.' };
  }

  // Update clock: deduct elapsed time and add increment
  if (!state.config.timeControl.unlimited) {
    const rem = computeRemainingMs(state.clock, seatColor, nowMs);
    state.clock.whiteMs = rem.whiteMs;
    state.clock.blackMs = rem.blackMs;
    if (seatColor === 'w') {
      state.clock.whiteMs += state.config.timeControl.incrementMs;
    } else {
      state.clock.blackMs += state.config.timeControl.incrementMs;
    }
    state.clock.turnStartedAt = nowMs;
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
    if (swapSides) {
      const prevW = state.seats.w;
      state.seats.w = state.seats.b;
      state.seats.b = prevW;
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
