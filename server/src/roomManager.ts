import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  addOrReconnectClient,
  applyPlayerMove,
  checkClockTimeout,
  computeRemainingMs,
  createRoomState,
  disconnectClient,
  getClientSeat,
  offerOrAcceptDraw,
  placeSpectatorBet,
  requestRematch,
  resignMatch,
  setSeatReady,
  setSpectatorCheer,
  sitOnChair,
  standFromChair,
  toPublicRoomState,
  updateRoomConfig,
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
}

interface RoomEntry {
  state: RoomState;
  clients: Map<string, ConnectedClient>;
  timeoutHandle: ReturnType<typeof setTimeout> | null;
  lastActivityAt: number;
}

const IDLE_ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const EMOTE_COOLDOWN_MS = 400;

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateRoomId(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  let id = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    id += alphabet[bytes[i] % alphabet.length];
  }
  return id;
}

export function sanitizeRoomId(raw: string): string {
  const clean = raw.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  return clean || generateRoomId();
}

export class RoomManager {
  private readonly rooms = new Map<string, RoomEntry>();
  private readonly socketMeta = new WeakMap<WebSocket, { roomId: string; clientId: string }>();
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
    timeControl?: Partial<TimeControlConfig>;
    modeId?: GameModeId;
    customFen?: string;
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

    const state = createRoomState(roomId, options?.roomName ?? 'Mesa EleitoChess', now);
    if (options?.timeControl || options?.modeId) {
      updateRoomConfig(state, '__init__', {
        timeControl: options.timeControl,
        modeId: options.modeId,
        customFen: options.customFen,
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
    return this.rooms.get(sanitizeRoomId(roomId));
  }

  getOrCreateRoom(roomId: string): RoomEntry {
    const cleanId = sanitizeRoomId(roomId);
    const existing = this.rooms.get(cleanId);
    if (existing) return existing;
    this.createRoom({ roomId: cleanId });
    return this.rooms.get(cleanId)!;
  }

  handleMessage(ws: WebSocket, rawData: string): void {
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
        this.broadcastState(room, now);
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
    // If socket was already in another room, clean up first
    if (this.socketMeta.has(ws)) {
      this.handleDisconnect(ws);
    }

    const room = this.getOrCreateRoom(msg.roomId);
    const now = Date.now();
    room.lastActivityAt = now;

    // Check timeout before sending state
    if (checkClockTimeout(room.state, now)) {
      this.rescheduleClockTimeout(room, now);
    }

    const clientId = crypto.randomUUID();
    const playerToken =
      typeof msg.playerToken === 'string' && msg.playerToken.trim().length >= 8
        ? msg.playerToken.trim().slice(0, 128)
        : crypto.randomBytes(24).toString('hex');
    const tokenHash = hashToken(playerToken);
    const cleanName = String(msg.name ?? '').trim().slice(0, 24) || 'Jogador';

    const { seat } = addOrReconnectClient(room.state, clientId, cleanName, tokenHash);

    room.clients.set(clientId, {
      ws,
      clientId,
      name: cleanName,
      tokenHash,
      lastEmoteAt: 0,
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
