import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  addOrReconnectClient,
  applyPlayerMove,
  checkClockTimeout,
  computeRemainingMs,
  createRoomState,
  disconnectClient,
  getActiveTurnClientId,
  getClientSeat,
  giveTimeToOpponent,
  isValidRoomCode,
  normalizeRoomCode,
  offerOrAcceptDraw,
  offerOrAcceptTakeback,
  placeSpectatorBet,
  requestRematch,
  resignMatch,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  setSeatReady,
  setSpectatorCheer,
  sitOnChair,
  standFromChair,
  toggleAssistedTraining,
  toPublicRoomState,
  updateRoomConfig,
  updateSeatLatency,
  verifyRoomAccess,
  type ClientMessage,
  type EmoteEvent,
  type GameModeId,
  type RoomState,
  type ServerMessage,
  type TimeControlConfig,
} from '@eleitochess/shared';

interface ConnectedClient {
  ws: WebSocket;
  clientId: string;
  name: string;
  tokenHash: string;
  lastEmoteAt: number;
  msgCount: number;
  msgWindowStart: number;
}

interface RoomEntry {
  state: RoomState;
  clients: Map<string, ConnectedClient>;
  timeoutHandle: ReturnType<typeof setTimeout> | null;
  lastActivityAt: number;
}

const IDLE_ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const EMOTE_COOLDOWN_MS = 400;
const MAX_WS_PAYLOAD_BYTES = 8 * 1024;
const MAX_MSGS_PER_SECOND = 30;
const MAX_FAILED_AUTH = 6;
const AUTH_LOCKOUT_MS = 30_000;

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function hashRoomPassword(roomId: string, password: string): string {
  return crypto.createHash('sha256').update(`${roomId}:${password}`).digest('hex');
}

export function generateRoomId(): string {
  let id = '';
  const bytes = crypto.randomBytes(ROOM_CODE_LENGTH);
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    id += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return id;
}

export function sanitizeRoomId(raw: string): string {
  const clean = normalizeRoomCode(raw);
  return isValidRoomCode(clean) ? clean : generateRoomId();
}

export class RoomManager {
  private readonly rooms = new Map<string, RoomEntry>();
  private readonly socketMeta = new WeakMap<WebSocket, { roomId: string; clientId: string }>();
  private readonly authFailures = new WeakMap<WebSocket, { count: number; until: number }>();
  private cleanupTimer: ReturnType<typeof setInterval>;

  constructor() {
    this.cleanupTimer = setInterval(() => this.pruneIdleRooms(), 10 * 60 * 1000);
    this.cleanupTimer.unref();
  }

  dispose(): void {
    clearInterval(this.cleanupTimer);
    for (const room of this.rooms.values()) {
      if (room.timeoutHandle) clearTimeout(room.timeoutHandle);
    }
    this.rooms.clear();
  }

  createRoom(options?: {
    roomId?: string;
    roomName?: string;
    password?: string;
    timeControl?: Partial<TimeControlConfig>;
    modeId?: GameModeId;
    customFen?: string;
    kingOfTable?: boolean;
  }): RoomState {
    const now = Date.now();
    let roomId = options?.roomId ? sanitizeRoomId(options.roomId) : generateRoomId();
    while (!options?.roomId && this.rooms.has(roomId)) {
      roomId = generateRoomId();
    }

    const existing = this.rooms.get(roomId);
    if (existing) {
      existing.lastActivityAt = now;
      return existing.state;
    }

    const cleanPass = typeof options?.password === 'string' ? options.password.trim().slice(0, 64) : '';
    const passwordHash = cleanPass ? hashRoomPassword(roomId, cleanPass) : null;

    const state = createRoomState(roomId, options?.roomName ?? 'Mesa EleitoChess', now, passwordHash);
    if (options?.timeControl || options?.modeId || typeof options?.kingOfTable === 'boolean') {
      updateRoomConfig(state, '__init__', {
        timeControl: options.timeControl,
        modeId: options.modeId,
        customFen: options.customFen,
        kingOfTable: options.kingOfTable,
      });
    }

    this.rooms.set(roomId, {
      state,
      clients: new Map(),
      timeoutHandle: null,
      lastActivityAt: now,
    });
    return state;
  }

  getRoom(roomId: string): RoomEntry | undefined {
    const clean = normalizeRoomCode(roomId);
    if (!isValidRoomCode(clean)) return undefined;
    return this.rooms.get(clean);
  }

  getOrCreateRoom(roomId: string): RoomEntry {
    const cleanId = sanitizeRoomId(roomId);
    const existing = this.rooms.get(cleanId);
    if (existing) return existing;
    this.createRoom({ roomId: cleanId });
    return this.rooms.get(cleanId)!;
  }

  handleMessage(ws: WebSocket, rawData: string): void {
    if (Buffer.byteLength(rawData, 'utf8') > MAX_WS_PAYLOAD_BYTES) {
      this.send(ws, { type: 'error', message: 'Mensagem muito grande.' });
      return;
    }

    let msg: ClientMessage;
    try {
      msg = JSON.parse(rawData) as ClientMessage;
    } catch {
      this.send(ws, { type: 'error', message: 'Mensagem JSON inválida.' });
      return;
    }

    if (!msg || typeof msg.type !== 'string') {
      this.send(ws, { type: 'error', message: 'Tipo de mensagem ausente.' });
      return;
    }

    if (msg.type === 'ping') {
      const now = Date.now();
      this.send(ws, { type: 'pong', ts: Number(msg.ts) || now, serverNow: now });
      if (typeof msg.latencyMs === 'number' && Number.isFinite(msg.latencyMs)) {
        const meta = this.socketMeta.get(ws);
        if (meta) {
          const room = this.rooms.get(meta.roomId);
          if (room && updateSeatLatency(room.state, meta.clientId, msg.latencyMs)) {
            this.broadcast(room, {
              type: 'seat-ping',
              whiteMs: room.state.seats.w?.latencyMs ?? null,
              blackMs: room.state.seats.b?.latencyMs ?? null,
            });
          }
        }
      }
      return;
    }

    if (msg.type === 'join') {
      this.handleJoin(ws, msg);
      return;
    }

    const meta = this.socketMeta.get(ws);
    if (!meta) {
      this.send(ws, { type: 'error', message: 'Envie "join" antes de interagir com a sala.' });
      return;
    }

    const room = this.rooms.get(meta.roomId);
    const client = room?.clients.get(meta.clientId);
    if (!room || !client) {
      this.send(ws, { type: 'error', message: 'Sala não encontrada.' });
      return;
    }

    const now = Date.now();
    // Lightweight per-socket rate limiting
    if (now - client.msgWindowStart > 1000) {
      client.msgWindowStart = now;
      client.msgCount = 0;
    }
    client.msgCount++;
    if (client.msgCount > MAX_MSGS_PER_SECOND) {
      this.send(ws, { type: 'error', message: 'Muitas ações seguidas. Aguarde um instante.' });
      return;
    }

    room.lastActivityAt = now;

    switch (msg.type) {
      case 'sit': {
        const res = sitOnChair(room.state, client.clientId, client.name, client.tokenHash, msg.color);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Não foi possível sentar.' });
          return;
        }
        this.broadcastState(room, now);
        return;
      }

      case 'stand': {
        const res = standFromChair(room.state, client.clientId);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Não foi possível levantar.' });
          return;
        }
        this.broadcastState(room, now);
        return;
      }

      case 'ready': {
        const res = setSeatReady(room.state, client.clientId, Boolean(msg.ready), now);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Erro ao alterar pronto.' });
          return;
        }
        this.rescheduleClockTimeout(room, now);
        this.broadcastState(room, now);
        return;
      }

      case 'update-config': {
        const res = updateRoomConfig(room.state, client.clientId, {
          timeControl: msg.timeControl,
          modeId: msg.modeId,
          customFen: msg.customFen,
          kingOfTable: msg.kingOfTable,
          teamRelay: msg.teamRelay,
        });
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Erro ao atualizar regras.' });
          return;
        }
        this.rescheduleClockTimeout(room, now);
        this.broadcastState(room, now);
        return;
      }

      case 'move': {
        const res = applyPlayerMove(
          room.state,
          client.clientId,
          msg.from,
          msg.to,
          msg.promotion,
          now
        );
        if (!res.ok) {
          if (res.finished) {
            this.rescheduleClockTimeout(room, now);
            this.broadcastState(room, now);
          }
          this.send(ws, { type: 'error', message: res.error ?? 'Lance inválido.' });
          return;
        }
        this.rescheduleClockTimeout(room, now);
        // Broadcast tiny incremental delta instead of full move list (>95% bandwidth savings!)
        // When Rei da Mesa rotates seats at match end, broadcast full state so seats update cleanly!
        if (res.move && !(res.finished && room.state.config.kingOfTable)) {
          this.broadcast(room, {
            type: 'move-applied',
            move: res.move,
            fen: room.state.fen,
            turn: room.state.turn,
            clock: room.state.clock,
            drawOfferBy: room.state.drawOfferBy,
            takebackOfferBy: room.state.takebackOfferBy,
            status: room.state.status,
            result: room.state.result,
            lastSettlements: room.state.lastSettlements,
            teamTurnIndex: room.state.teamTurnIndex
              ? { ...room.state.teamTurnIndex }
              : { w: 0, b: 0 },
            activeTurnClientId: getActiveTurnClientId(room.state),
            serverNow: now,
          });
        } else {
          this.broadcastState(room, now);
        }
        return;
      }

      case 'resign': {
        const res = resignMatch(room.state, client.clientId, now);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Não foi possível desistir.' });
          return;
        }
        this.rescheduleClockTimeout(room, now);
        this.broadcastState(room, now);
        return;
      }

      case 'draw-offer': {
        const res = offerOrAcceptDraw(room.state, client.clientId, now);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Erro na proposta de empate.' });
          return;
        }
        this.rescheduleClockTimeout(room, now);
        this.broadcastState(room, now);
        return;
      }

      case 'takeback': {
        const res = offerOrAcceptTakeback(room.state, client.clientId, now);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Erro ao voltar lance.' });
          return;
        }
        this.rescheduleClockTimeout(room, now);
        this.broadcastState(room, now);
        return;
      }

      case 'give-time': {
        const res = giveTimeToOpponent(room.state, client.clientId, now);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Não foi possível dar +15s.' });
          return;
        }
        this.rescheduleClockTimeout(room, now);
        this.broadcastState(room, now);
        return;
      }

      case 'toggle-assist': {
        const res = toggleAssistedTraining(room.state, client.clientId, Boolean(msg.enabled));
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Erro no Modo Treino.' });
          return;
        }
        this.broadcastState(room, now);
        return;
      }

      case 'rematch': {
        const res = requestRematch(room.state, client.clientId, Boolean(msg.swapSides), now);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Erro na revanche.' });
          return;
        }
        this.rescheduleClockTimeout(room, now);
        this.broadcastState(room, now);
        return;
      }

      case 'bet': {
        const res = placeSpectatorBet(room.state, client.clientId, msg.side, msg.amount);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Aposta rejeitada.' });
          return;
        }
        this.broadcastState(room, now);
        return;
      }

      case 'cheer': {
        setSpectatorCheer(room.state, client.clientId, msg.side);
        this.broadcastState(room, now);
        return;
      }

      case 'emote': {
        if (now - client.lastEmoteAt < EMOTE_COOLDOWN_MS) return;
        client.lastEmoteAt = now;
        const emoji = String(msg.emoji ?? '').trim().slice(0, 12);
        if (!emoji) return;
        const text = msg.text ? String(msg.text).trim().slice(0, 42) : undefined;
        const seat = getClientSeat(room.state, client.clientId);
        const emote: EmoteEvent = {
          id: crypto.randomUUID(),
          fromClientId: client.clientId,
          fromName: client.name,
          fromRole: seat ?? 'spectator',
          emoji,
          text,
          soundKind: msg.soundKind,
          timestamp: now,
        };
        this.broadcast(room, { type: 'emote', emote });
        return;
      }

      case 'h2h-share': {
        const rivalName = String(msg.rivalName ?? '').trim().slice(0, 24);
        if (!rivalName) return;
        const peerMsg: ServerMessage = {
          type: 'h2h-peer',
          fromClientId: client.clientId,
          fromName: client.name,
          rivalName,
          wins: Math.max(0, Math.floor(Number(msg.wins) || 0)),
          losses: Math.max(0, Math.floor(Number(msg.losses) || 0)),
          draws: Math.max(0, Math.floor(Number(msg.draws) || 0)),
        };
        for (const [otherId, other] of room.clients.entries()) {
          if (otherId !== client.clientId) {
            this.send(other.ws, peerMsg);
          }
        }
        return;
      }
    }
  }

  handleDisconnect(ws: WebSocket): void {
    const meta = this.socketMeta.get(ws);
    if (!meta) return;
    this.socketMeta.delete(ws);

    const room = this.rooms.get(meta.roomId);
    if (!room) return;
    room.clients.delete(meta.clientId);
    disconnectClient(room.state, meta.clientId);
    const now = Date.now();
    room.lastActivityAt = now;
    this.broadcastState(room, now);
  }

  private handleJoin(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'join' }>
  ): void {
    const now = Date.now();
    const cleanCode = normalizeRoomCode(msg.roomId || '');
    if (!isValidRoomCode(cleanCode)) {
      this.send(ws, {
        type: 'error',
        message: 'Código de mesa inválido. Use exatamente 5 caracteres (ex: K7M9P).',
      });
      return;
    }

    // Brute-force password protection
    const failState = this.authFailures.get(ws);
    if (failState && failState.until > now) {
      this.send(ws, {
        type: 'auth-required',
        roomId: cleanCode,
        roomName: 'Mesa protegida',
        message: 'Muitas tentativas incorretas. Aguarde alguns segundos.',
      });
      return;
    }

    if (this.socketMeta.has(ws)) {
      this.handleDisconnect(ws);
    }

    const room = this.getOrCreateRoom(cleanCode);
    room.lastActivityAt = now;

    const playerToken =
      typeof msg.playerToken === 'string' && msg.playerToken.trim().length >= 8
        ? msg.playerToken.trim().slice(0, 128)
        : crypto.randomBytes(24).toString('hex');
    const tokenHash = hashToken(playerToken);

    const providedPass = typeof msg.password === 'string' ? msg.password.trim().slice(0, 64) : '';
    const passHash = providedPass ? hashRoomPassword(cleanCode, providedPass) : null;

    if (!verifyRoomAccess(room.state, passHash, tokenHash)) {
      if (providedPass) {
        const nextCount = (failState?.count ?? 0) + 1;
        this.authFailures.set(ws, {
          count: nextCount,
          until: nextCount >= MAX_FAILED_AUTH ? now + AUTH_LOCKOUT_MS : 0,
        });
      }
      this.send(ws, {
        type: 'auth-required',
        roomId: room.state.roomId,
        roomName: room.state.roomName,
        message: providedPass ? 'Senha incorreta. Tente novamente.' : 'Esta mesa exige senha para entrar.',
      });
      return;
    }

    this.authFailures.delete(ws);

    if (checkClockTimeout(room.state, now)) {
      this.rescheduleClockTimeout(room, now);
    }

    const clientId = crypto.randomUUID();
    const cleanName = String(msg.name ?? '').trim().slice(0, 24) || 'Jogador';
    const joinRes = addOrReconnectClient(room.state, clientId, cleanName, tokenHash);
    if (!joinRes.ok) {
      this.send(ws, {
        type: 'error',
        message: joinRes.error ?? 'Sala lotada (máximo 6 pessoas: 2 jogando e 4 assistindo).',
      });
      return;
    }
    const { seat } = joinRes;

    room.clients.set(clientId, {
      ws,
      clientId,
      name: cleanName,
      tokenHash,
      lastEmoteAt: 0,
      msgCount: 0,
      msgWindowStart: now,
    });
    this.socketMeta.set(ws, { roomId: room.state.roomId, clientId });

    const publicState = toPublicRoomState(room.state, now);
    this.send(ws, {
      type: 'welcome',
      clientId,
      playerToken,
      seat,
      state: publicState,
    });

    for (const [otherId, other] of room.clients.entries()) {
      if (otherId !== clientId) {
        this.send(other.ws, { type: 'state', state: publicState });
      }
    }
  }

  private rescheduleClockTimeout(room: RoomEntry, nowMs: number): void {
    if (room.timeoutHandle) {
      clearTimeout(room.timeoutHandle);
      room.timeoutHandle = null;
    }

    const { state } = room;
    if (
      state.status !== 'playing' ||
      state.config.timeControl.unlimited ||
      !state.clock.running
    ) {
      return;
    }

    const rem = computeRemainingMs(state.clock, state.turn, nowMs);
    const activeMs = state.turn === 'w' ? rem.whiteMs : rem.blackMs;
    const delayMs = Math.max(25, activeMs + 35);

    room.timeoutHandle = setTimeout(() => {
      room.timeoutHandle = null;
      const fireNow = Date.now();
      if (checkClockTimeout(room.state, fireNow)) {
        this.broadcastState(room, fireNow);
      } else {
        this.rescheduleClockTimeout(room, fireNow);
      }
    }, delayMs);
    room.timeoutHandle.unref();
  }

  private broadcastState(room: RoomEntry, nowMs: number): void {
    const publicState = toPublicRoomState(room.state, nowMs);
    this.broadcast(room, { type: 'state', state: publicState });
  }

  private broadcast(room: RoomEntry, msg: ServerMessage): void {
    const payload = JSON.stringify(msg);
    for (const client of room.clients.values()) {
      if (client.ws.readyState === client.ws.OPEN) {
        client.ws.send(payload);
      }
    }
  }

  private send(ws: WebSocket, msg: ServerMessage): void {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  private pruneIdleRooms(): void {
    const now = Date.now();
    for (const [id, room] of this.rooms.entries()) {
      if (room.clients.size === 0 && now - room.lastActivityAt > IDLE_ROOM_TTL_MS) {
        if (room.timeoutHandle) clearTimeout(room.timeoutHandle);
        this.rooms.delete(id);
      }
    }
  }
}
