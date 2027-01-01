import { useCallback, useEffect, useRef, useState } from 'react';
import {
  tryApplyMove,
  type ClientMessage,
  type Color,
  type EmoteEvent,
  type GameModeId,
  type PieceSymbol,
  type PublicRoomState,
  type ServerMessage,
  type TimeControlConfig,
} from '@eleitochess/shared';
import { getWsUrl } from '../lib/config.ts';
import { getRoomToken, saveRoomToken } from '../lib/localStats.ts';
import { isEmotesMuted, playEmoteSound } from '../lib/sound.ts';

export interface PeerH2hInfo {
  fromClientId: string;
  fromName: string;
  rivalName: string;
  wins: number;
  losses: number;
  draws: number;
}

export interface AuthPromptState {
  roomId: string;
  roomName: string;
  message: string;
}

export interface UseChessRoomResult {
  connected: boolean;
  reconnecting: boolean;
  latencyMs: number | null;
  clientId: string | null;
  mySeat: Color | null;
  roomState: PublicRoomState | null;
  /** Optimistic FEN preview for 0ms perceived local move latency */
  displayFen: string | null;
  displayLastMove: { from: string; to: string } | null;
  clockOffsetMs: number;
  lastError: string | null;
  roomFullError: string | null;
  clearError: () => void;
  authPrompt: AuthPromptState | null;
  submitPassword: (password: string) => void;
  floatingEmotes: EmoteEvent[];
  peerH2h: PeerH2hInfo | null;
  sit: (color: Color) => void;
  stand: () => void;
  setReady: (ready: boolean) => void;
  updateConfig: (patch: {
    timeControl?: Partial<TimeControlConfig>;
    modeId?: GameModeId;
    customFen?: string;
    kingOfTable?: boolean;
    teamRelay?: boolean;
  }) => void;
  sendMove: (from: string, to: string, promotion?: Exclude<PieceSymbol, 'p' | 'k'>) => void;
  resign: () => void;
  offerDraw: () => void;
  requestTakeback: () => void;
  giveTime: () => void;
  toggleAssist: (enabled: boolean) => void;
  requestRematch: (swapSides: boolean) => void;
  placeBet: (side: Color, amount: number) => void;
  cheer: (side: Color | null) => void;
  sendEmote: (emoji: string, text?: string, soundKind?: EmoteEvent['soundKind']) => void;
  shareH2h: (rivalName: string, wins: number, losses: number, draws: number) => void;
}

function getSessionPass(roomId: string): string | undefined {
  try {
    return sessionStorage.getItem(`eleitochess_pass_${roomId}`) || undefined;
  } catch {
    return undefined;
  }
}

function saveSessionPass(roomId: string, pass: string): void {
  try {
    sessionStorage.setItem(`eleitochess_pass_${roomId}`, pass);
  } catch {
    // Ignore storage errors
  }
}

export function useChessRoom(roomId: string, playerName: string): UseChessRoomResult {
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<PublicRoomState | null>(null);
  const [optimistic, setOptimistic] = useState<{
    basePly: number;
    fen: string;
    from: string;
    to: string;
  } | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [lastError, setLastError] = useState<string | null>(null);
  const [roomFullError, setRoomFullError] = useState<string | null>(null);
  const [authPrompt, setAuthPrompt] = useState<AuthPromptState | null>(null);
  const [floatingEmotes, setFloatingEmotes] = useState<EmoteEvent[]>([]);
  const [peerH2h, setPeerH2h] = useState<PeerH2hInfo | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const nameRef = useRef(playerName);
  nameRef.current = playerName;
  const passwordRef = useRef<string | undefined>(getSessionPass(roomId));
  const roomStateRef = useRef<PublicRoomState | null>(null);
  roomStateRef.current = roomState;
  const latencyRef = useRef<number | null>(null);

  const mySeat: Color | null =
    roomState && clientId
      ? roomState.teamSeats?.w?.some((s) => s.clientId === clientId) ||
        roomState.seats.w?.clientId === clientId
        ? 'w'
        : roomState.teamSeats?.b?.some((s) => s.clientId === clientId) ||
            roomState.seats.b?.clientId === clientId
          ? 'b'
          : null
      : null;

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const sendJoin = useCallback(
    (ws: WebSocket, passwordOverride?: string) => {
      const joinMsg: ClientMessage = {
        type: 'join',
        roomId,
        name: nameRef.current || 'Jogador',
        playerToken: getRoomToken(roomId),
        password: passwordOverride ?? passwordRef.current,
      };
      ws.send(JSON.stringify(joinMsg));
    },
    [roomId]
  );

  useEffect(() => {
    if (!roomId) return;
    passwordRef.current = getSessionPass(roomId);
    setAuthPrompt(null);
    setRoomFullError(null);
    setOptimistic(null);

    let disposed = false;
    let attempt = 0;
    let retryTimer: number | null = null;
    let pingTimer: number | null = null;
    let initialLatencySynced = false;

    const connect = () => {
      if (disposed) return;
      const ws = new WebSocket(getWsUrl(roomId));
      wsRef.current = ws;

      let awaitingPong = false;
      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        attempt = 0;
        initialLatencySynced = false;
        setConnected(true);
        setReconnecting(false);
        sendJoin(ws);
        ws.send(
          JSON.stringify({
            type: 'ping',
            ts: Date.now(),
            latencyMs: latencyRef.current ?? undefined,
          })
        );
        // 4G/Wi-Fi switch watchdog + periodic seat latency reporting every 6s
        pingTimer = window.setInterval(() => {
          if (ws.readyState !== WebSocket.OPEN) return;
          if (awaitingPong) {
            ws.close();
            return;
          }
          awaitingPong = true;
          ws.send(
            JSON.stringify({
              type: 'ping',
              ts: Date.now(),
              latencyMs: latencyRef.current ?? undefined,
            })
          );
        }, 6_000);
      };

      ws.onmessage = (event) => {
        if (disposed) return;
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }

        switch (msg.type) {
          case 'welcome':
            saveRoomToken(roomId, msg.playerToken);
            setAuthPrompt(null);
            setClientId(msg.clientId);
            setRoomState(msg.state);
            setOptimistic(null);
            setClockOffsetMs(msg.state.serverNow - Date.now());
            break;

          case 'state':
            setRoomState(msg.state);
            setOptimistic(null);
            setClockOffsetMs(msg.state.serverNow - Date.now());
            break;

          case 'move-applied':
            // Apply tiny incremental delta without re-downloading full move list!
            setOptimistic(null);
            setClockOffsetMs(msg.serverNow - Date.now());
            setRoomState((prev) => {
              if (!prev) return prev;
              const alreadyHas = prev.moves.some((m) => m.ply === msg.move.ply);
              const nextMoves = alreadyHas ? prev.moves : [...prev.moves, msg.move];
              const finished = msg.status === 'finished';
              return {
                ...prev,
                fen: msg.fen,
                turn: msg.turn,
                clock: msg.clock,
                drawOfferBy: msg.drawOfferBy,
                takebackOfferBy: msg.takebackOfferBy,
                status: msg.status,
                result: msg.result,
                lastSettlements: msg.lastSettlements,
                bets: finished ? [] : prev.bets,
                seats: finished
                  ? {
                      w: prev.seats.w ? { ...prev.seats.w, ready: false } : null,
                      b: prev.seats.b ? { ...prev.seats.b, ready: false } : null,
                    }
                  : prev.seats,
                teamSeats: finished
                  ? {
                      w: (prev.teamSeats?.w ?? []).map((s) => ({ ...s, ready: false })),
                      b: (prev.teamSeats?.b ?? []).map((s) => ({ ...s, ready: false })),
                    }
                  : prev.teamSeats,
                teamTurnIndex: msg.teamTurnIndex ?? prev.teamTurnIndex,
                activeTurnClientId:
                  msg.activeTurnClientId !== undefined
                    ? msg.activeTurnClientId
                    : prev.activeTurnClientId,
                moves: nextMoves,
                serverNow: msg.serverNow,
              };
            });
            break;

          case 'auth-required':
            setAuthPrompt({
              roomId: msg.roomId,
              roomName: msg.roomName,
              message: msg.message,
            });
            break;

          case 'pong': {
            awaitingPong = false;
            const rtt = Math.max(1, Date.now() - msg.ts);
            const oneWay = Math.round(rtt / 2);
            latencyRef.current = oneWay;
            setLatencyMs(oneWay);
            setClockOffsetMs(msg.serverNow - Date.now());
            // Immediately share our first measured ping with opponent (~350ms after join)
            if (!initialLatencySynced && ws.readyState === WebSocket.OPEN) {
              initialLatencySynced = true;
              window.setTimeout(() => {
                if (!disposed && ws.readyState === WebSocket.OPEN) {
                  ws.send(
                    JSON.stringify({
                      type: 'ping',
                      ts: Date.now(),
                      latencyMs: latencyRef.current ?? oneWay,
                    })
                  );
                }
              }, 350);
            }
            break;
          }

          case 'seat-ping':
            setRoomState((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                seats: {
                  w: prev.seats.w ? { ...prev.seats.w, latencyMs: msg.whiteMs } : null,
                  b: prev.seats.b ? { ...prev.seats.b, latencyMs: msg.blackMs } : null,
                },
              };
            });
            break;

          case 'emote':
            if (!isEmotesMuted()) {
              playEmoteSound(msg.emote.soundKind);
              setFloatingEmotes((prev) => [...prev.slice(-6), msg.emote]);
              window.setTimeout(() => {
                setFloatingEmotes((prev) => prev.filter((e) => e.id !== msg.emote.id));
              }, 3400);
            }
            break;

          case 'h2h-peer':
            setPeerH2h({
              fromClientId: msg.fromClientId,
              fromName: msg.fromName,
              rivalName: msg.rivalName,
              wins: msg.wins,
              losses: msg.losses,
              draws: msg.draws,
            });
            break;

          case 'error':
            setOptimistic(null); // Roll back optimistic preview if server rejected
            if (!roomStateRef.current && /lotada/i.test(msg.message)) {
              setRoomFullError(msg.message);
              disposed = true;
              ws.close();
              break;
            }
            setLastError(msg.message);
            window.setTimeout(() => {
              setLastError((cur) => (cur === msg.message ? null : cur));
            }, 4000);
            break;
        }
      };

      ws.onclose = () => {
        if (pingTimer !== null) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        if (disposed) return;
        setConnected(false);
        setReconnecting(true);
        const delay = Math.min(8000, 600 * Math.pow(1.6, attempt++));
        retryTimer = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.close();
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (pingTimer !== null) window.clearInterval(pingTimer);
      const sock = wsRef.current;
      wsRef.current = null;
      // Avoid closing while CONNECTING so Firefox never logs spurious handshake failure warnings;
      // onopen checks `if (disposed) { ws.close(); return; }`.
      if (sock && sock.readyState === WebSocket.OPEN) {
        sock.close();
      }
    };
  }, [roomId, sendJoin]);

  const submitPassword = useCallback(
    (password: string) => {
      const clean = password.trim();
      passwordRef.current = clean;
      saveSessionPass(roomId, clean);
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        sendJoin(ws, clean);
      }
    },
    [roomId, sendJoin]
  );

  const clearError = useCallback(() => setLastError(null), []);
  const sit = useCallback((color: Color) => send({ type: 'sit', color }), [send]);
  const stand = useCallback(() => send({ type: 'stand' }), [send]);
  const setReady = useCallback((ready: boolean) => send({ type: 'ready', ready }), [send]);
  const updateConfig = useCallback(
    (patch: {
      timeControl?: Partial<TimeControlConfig>;
      modeId?: GameModeId;
      customFen?: string;
      kingOfTable?: boolean;
      teamRelay?: boolean;
    }) => send({ type: 'update-config', ...patch }),
    [send]
  );
  const sendMove = useCallback(
    (from: string, to: string, promotion?: Exclude<PieceSymbol, 'p' | 'k'>) => {
      // Optimistic local move for 0ms visual lag!
      const cur = roomStateRef.current;
      if (cur && cur.status === 'playing') {
        const applied = tryApplyMove(cur.fen, from, to, promotion);
        if (applied) {
          setOptimistic({
            basePly: cur.moves.length,
            fen: applied.fenAfter,
            from,
            to,
          });
        }
      }
      send({ type: 'move', from, to, promotion });
    },
    [send]
  );
  const resign = useCallback(() => send({ type: 'resign' }), [send]);
  const offerDraw = useCallback(() => send({ type: 'draw-offer' }), [send]);
  const requestTakeback = useCallback(() => send({ type: 'takeback' }), [send]);
  const giveTime = useCallback(() => send({ type: 'give-time' }), [send]);
  const toggleAssist = useCallback(
    (enabled: boolean) => send({ type: 'toggle-assist', enabled }),
    [send]
  );
  const requestRematch = useCallback(
    (swapSides: boolean) => send({ type: 'rematch', swapSides }),
    [send]
  );
  const placeBet = useCallback(
    (side: Color, amount: number) => send({ type: 'bet', side, amount }),
    [send]
  );
  const cheer = useCallback((side: Color | null) => send({ type: 'cheer', side }), [send]);
  const sendEmote = useCallback(
    (emoji: string, text?: string, soundKind?: EmoteEvent['soundKind']) =>
      send({ type: 'emote', emoji, text, soundKind }),
    [send]
  );
  const shareH2h = useCallback(
    (rivalName: string, wins: number, losses: number, draws: number) =>
      send({ type: 'h2h-share', rivalName, wins, losses, draws }),
    [send]
  );

  const activeOptimistic =
    optimistic && roomState && optimistic.basePly === roomState.moves.length ? optimistic : null;

  const displayFen = activeOptimistic?.fen ?? roomState?.fen ?? null;
  const serverLast =
    roomState && roomState.moves.length > 0
      ? roomState.moves[roomState.moves.length - 1]
      : null;
  const displayLastMove = activeOptimistic
    ? { from: activeOptimistic.from, to: activeOptimistic.to }
    : serverLast
      ? { from: serverLast.from, to: serverLast.to }
      : null;

  return {
    connected,
    reconnecting,
    latencyMs,
    clientId,
    mySeat,
    roomState,
    displayFen,
    displayLastMove,
    clockOffsetMs,
    lastError,
    roomFullError,
    clearError,
    authPrompt,
    submitPassword,
    floatingEmotes,
    peerH2h,
    sit,
    stand,
    setReady,
    updateConfig,
    sendMove,
    resign,
    offerDraw,
    requestTakeback,
    giveTime,
    toggleAssist,
    requestRematch,
    placeBet,
    cheer,
    sendEmote,
    shareH2h,
  };
}
