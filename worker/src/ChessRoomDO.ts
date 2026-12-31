import { DurableObject } from 'cloudflare:workers';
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

export interface Env {
  ROOMS: DurableObjectNamespace;
  ASSETS?: Fetcher;
  ALLOWED_ORIGINS?: string;
}

interface SocketAttachment {
  clientId: string;
  name: string;
  tokenHash: string;
  joined: boolean;
  lastEmoteAt: number;
}

const STORAGE_KEY = 'room_state';
const EMOTE_COOLDOWN_MS = 400;

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export class ChessRoomDO extends DurableObject<Env> {
  private roomState: RoomState | null = null;

  private async loadState(): Promise<RoomState | null> {
    if (this.roomState) return this.roomState;
    const stored = await this.ctx.storage.get<RoomState>(STORAGE_KEY);
    if (stored) {
      this.roomState = stored;
    }
    return this.roomState;
  }

  private async saveState(state: RoomState): Promise<void> {
    this.roomState = state;
    await this.ctx.storage.put(STORAGE_KEY, state);
  }

  private async ensureState(roomId: string): Promise<RoomState> {
    const existing = await this.loadState();
    if (existing) return existing;
    const created = createRoomState(roomId, 'Mesa EleitoChess', Date.now());
    await this.saveState(created);
    return created;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // WebSocket upgrade handled via Hibernation API
    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const roomId = url.searchParams.get('roomId') || 'mesa';
      await this.ensureState(roomId);

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);

      this.ctx.acceptWebSocket(server);
      const attachment: SocketAttachment = {
        clientId: crypto.randomUUID(),
        name: 'Jogador',
        tokenHash: '',
        joined: false,
        lastEmoteAt: 0,
      };
      server.serializeAttachment(attachment);

      return new Response(null, { status: 101, webSocket: client });
    }

    if (request.method === 'POST' && url.pathname === '/init') {
      const body = (await request.json().catch(() => ({}))) as {
        roomId?: string;
        roomName?: string;
        timeControl?: Partial<TimeControlConfig>;
        modeId?: GameModeId;
        customFen?: string;
      };
      const now = Date.now();
      const roomId = body.roomId || 'mesa';
      let state = await this.loadState();
      if (!state) {
        state = createRoomState(roomId, body.roomName ?? 'Mesa EleitoChess', now);
        if (body.timeControl || body.modeId) {
          updateRoomConfig(state, '__init__', {
            timeControl: body.timeControl,
            modeId: body.modeId,
            customFen: body.customFen,
          });
        }
        await this.saveState(state);
      }
      return Response.json(
        {
          roomId: state.roomId,
          roomName: state.roomName,
          state: toPublicRoomState(state, now),
        },
        { status: 201 }
      );
    }

    if (request.method === 'GET' && url.pathname === '/state') {
      const state = await this.loadState();
      if (!state) {
        return Response.json({ exists: false, error: 'Sala não encontrada.' }, { status: 404 });
      }
      const now = Date.now();
      if (checkClockTimeout(state, now)) {
        await this.saveState(state);
        await this.scheduleAlarm(state, now);
      }
      return Response.json({
        exists: true,
        state: toPublicRoomState(state, now),
      });
    }

    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const raw = typeof message === 'string' ? message : new TextDecoder().decode(message);
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      this.send(ws, { type: 'error', message: 'Mensagem JSON inválida.' });
      return;
    }

    if (!msg || typeof msg.type !== 'string') {
      this.send(ws, { type: 'error', message: 'Tipo de mensagem ausente.' });
      return;
    }

    const attachment = (ws.deserializeAttachment() as SocketAttachment | null) ?? {
      clientId: crypto.randomUUID(),
      name: 'Jogador',
      tokenHash: '',
      joined: false,
      lastEmoteAt: 0,
    };

    const now = Date.now();

    if (msg.type === 'join') {
      const state = await this.ensureState(msg.roomId || 'mesa');
      if (checkClockTimeout(state, now)) {
        await this.scheduleAlarm(state, now);
      }

      const playerToken =
        typeof msg.playerToken === 'string' && msg.playerToken.trim().length >= 8
          ? msg.playerToken.trim().slice(0, 128)
          : generateToken();
      const tokenHash = await sha256Hex(playerToken);
      const cleanName = String(msg.name ?? '').trim().slice(0, 24) || 'Jogador';

      const { seat } = addOrReconnectClient(state, attachment.clientId, cleanName, tokenHash);
      attachment.name = cleanName;
      attachment.tokenHash = tokenHash;
      attachment.joined = true;
      ws.serializeAttachment(attachment);

      await this.saveState(state);

      const publicState = toPublicRoomState(state, now);
      this.send(ws, {
        type: 'welcome',
        clientId: attachment.clientId,
        playerToken,
        seat,
        state: publicState,
      });
      this.broadcastExcept(ws, { type: 'state', state: publicState });
      return;
    }

    if (!attachment.joined) {
      this.send(ws, { type: 'error', message: 'Envie "join" antes de interagir com a sala.' });
      return;
    }

    const state = await this.loadState();
    if (!state) {
      this.send(ws, { type: 'error', message: 'Sala não encontrada.' });
      return;
    }

    switch (msg.type) {
      case 'sit': {
        const res = sitOnChair(
          state,
          attachment.clientId,
          attachment.name,
          attachment.tokenHash,
          msg.color
        );
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Não foi possível sentar.' });
          return;
        }
        await this.saveState(state);
        this.broadcastState(state, now);
        return;
      }

      case 'stand': {
        const res = standFromChair(state, attachment.clientId);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Não foi possível levantar.' });
          return;
        }
        await this.saveState(state);
        this.broadcastState(state, now);
        return;
      }

      case 'ready': {
        const res = setSeatReady(state, attachment.clientId, Boolean(msg.ready), now);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Erro ao alterar pronto.' });
          return;
        }
        await this.saveState(state);
        await this.scheduleAlarm(state, now);
        this.broadcastState(state, now);
        return;
      }

      case 'update-config': {
        const res = updateRoomConfig(state, attachment.clientId, {
          timeControl: msg.timeControl,
          modeId: msg.modeId,
          customFen: msg.customFen,
        });
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Erro ao atualizar regras.' });
          return;
        }
        await this.saveState(state);
        await this.scheduleAlarm(state, now);
        this.broadcastState(state, now);
        return;
      }

      case 'move': {
        const res = applyPlayerMove(
          state,
          attachment.clientId,
          msg.from,
          msg.to,
          msg.promotion,
          now
        );
        if (!res.ok) {
          if (res.finished) {
            await this.saveState(state);
            await this.scheduleAlarm(state, now);
            this.broadcastState(state, now);
          }
          this.send(ws, { type: 'error', message: res.error ?? 'Lance inválido.' });
          return;
        }
        await this.saveState(state);
        await this.scheduleAlarm(state, now);
        this.broadcastState(state, now);
        return;
      }

      case 'resign': {
        const res = resignMatch(state, attachment.clientId, now);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Não foi possível desistir.' });
          return;
        }
        await this.saveState(state);
        await this.scheduleAlarm(state, now);
        this.broadcastState(state, now);
        return;
      }

      case 'draw-offer': {
        const res = offerOrAcceptDraw(state, attachment.clientId, now);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Erro na proposta de empate.' });
          return;
        }
        await this.saveState(state);
        await this.scheduleAlarm(state, now);
        this.broadcastState(state, now);
        return;
      }

      case 'rematch': {
        const res = requestRematch(state, attachment.clientId, Boolean(msg.swapSides), now);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Erro na revanche.' });
          return;
        }
        await this.saveState(state);
        await this.scheduleAlarm(state, now);
        this.broadcastState(state, now);
        return;
      }

      case 'bet': {
        const res = placeSpectatorBet(state, attachment.clientId, msg.side, msg.amount);
        if (!res.ok) {
          this.send(ws, { type: 'error', message: res.error ?? 'Aposta rejeitada.' });
          return;
        }
        await this.saveState(state);
        this.broadcastState(state, now);
        return;
      }

      case 'cheer': {
        setSpectatorCheer(state, attachment.clientId, msg.side);
        await this.saveState(state);
        this.broadcastState(state, now);
        return;
      }

      case 'emote': {
        if (now - attachment.lastEmoteAt < EMOTE_COOLDOWN_MS) return;
        attachment.lastEmoteAt = now;
        ws.serializeAttachment(attachment);

        const emoji = String(msg.emoji ?? '').trim().slice(0, 12);
        if (!emoji) return;
        const text = msg.text ? String(msg.text).trim().slice(0, 42) : undefined;
        const seat = getClientSeat(state, attachment.clientId);
        const emote: EmoteEvent = {
          id: crypto.randomUUID(),
          fromClientId: attachment.clientId,
          fromName: attachment.name,
          fromRole: seat ?? 'spectator',
          emoji,
          text,
          soundKind: msg.soundKind,
          timestamp: now,
        };
        this.broadcast({ type: 'emote', emote });
        return;
      }

      case 'h2h-share': {
        const rivalName = String(msg.rivalName ?? '').trim().slice(0, 24);
        if (!rivalName) return;
        this.broadcastExcept(ws, {
          type: 'h2h-peer',
          fromClientId: attachment.clientId,
          fromName: attachment.name,
          rivalName,
          wins: Math.max(0, Math.floor(Number(msg.wins) || 0)),
          losses: Math.max(0, Math.floor(Number(msg.losses) || 0)),
          draws: Math.max(0, Math.floor(Number(msg.draws) || 0)),
        });
        return;
      }
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.handleSocketLeave(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.handleSocketLeave(ws);
  }

  async alarm(): Promise<void> {
    const state = await this.loadState();
    if (!state) return;
    const now = Date.now();
    if (checkClockTimeout(state, now)) {
      await this.saveState(state);
      this.broadcastState(state, now);
    } else {
      await this.scheduleAlarm(state, now);
    }
  }

  private async handleSocketLeave(ws: WebSocket): Promise<void> {
    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    if (!attachment?.joined) return;
    const state = await this.loadState();
    if (!state) return;
    disconnectClient(state, attachment.clientId);
    await this.saveState(state);
    this.broadcastState(state, Date.now());
  }

  private async scheduleAlarm(state: RoomState, nowMs: number): Promise<void> {
    if (
      state.status !== 'playing' ||
      state.config.timeControl.unlimited ||
      !state.clock.running
    ) {
      await this.ctx.storage.deleteAlarm();
      return;
    }

    const rem = computeRemainingMs(state.clock, state.turn, nowMs);
    const activeMs = state.turn === 'w' ? rem.whiteMs : rem.blackMs;
    const fireAt = nowMs + Math.max(50, activeMs + 40);
    await this.ctx.storage.setAlarm(fireAt);
  }

  private broadcastState(state: RoomState, nowMs: number): void {
    this.broadcast({ type: 'state', state: toPublicRoomState(state, nowMs) });
  }

  private broadcast(msg: ServerMessage): void {
    const payload = JSON.stringify(msg);
    for (const sock of this.ctx.getWebSockets()) {
      try {
        sock.send(payload);
      } catch {
        // Ignore stale sockets
      }
    }
  }

  private broadcastExcept(skip: WebSocket, msg: ServerMessage): void {
    const payload = JSON.stringify(msg);
    for (const sock of this.ctx.getWebSockets()) {
      if (sock === skip) continue;
      try {
        sock.send(payload);
      } catch {
        // Ignore stale sockets
      }
    }
  }

  private send(ws: WebSocket, msg: ServerMessage): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Ignore closed socket
    }
  }
}
