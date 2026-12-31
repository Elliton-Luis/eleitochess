import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClientMessage,
  Color,
  EmoteEvent,
  GameModeId,
  PieceSymbol,
  PublicRoomState,
  ServerMessage,
  TimeControlConfig,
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

export interface UseChessRoomResult {
  connected: boolean;
  reconnecting: boolean;
  clientId: string | null;
  mySeat: Color | null;
  roomState: PublicRoomState | null;
  clockOffsetMs: number;
  lastError: string | null;
  clearError: () => void;
  floatingEmotes: EmoteEvent[];
  peerH2h: PeerH2hInfo | null;
  sit: (color: Color) => void;
  stand: () => void;
  setReady: (ready: boolean) => void;
  updateConfig: (patch: {
    timeControl?: Partial<TimeControlConfig>;
    modeId?: GameModeId;
    customFen?: string;
  }) => void;
  sendMove: (from: string, to: string, promotion?: Exclude<PieceSymbol, 'p' | 'k'>) => void;
  resign: () => void;
  offerDraw: () => void;
  requestRematch: (swapSides: boolean) => void;
  placeBet: (side: Color, amount: number) => void;
  cheer: (side: Color | null) => void;
  sendEmote: (emoji: string, text?: string, soundKind?: EmoteEvent['soundKind']) => void;
  shareH2h: (rivalName: string, wins: number, losses: number, draws: number) => void;
}

export function useChessRoom(roomId: string, playerName: string): UseChessRoomResult {
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [clientId, setClientId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<PublicRoomState | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [lastError, setLastError] = useState<string | null>(null);
  const [floatingEmotes, setFloatingEmotes] = useState<EmoteEvent[]>([]);
  const [peerH2h, setPeerH2h] = useState<PeerH2hInfo | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const nameRef = useRef(playerName);
  nameRef.current = playerName;

  const mySeat: Color | null =
    roomState && clientId
      ? roomState.seats.w?.clientId === clientId
        ? 'w'
        : roomState.seats.b?.clientId === clientId
          ? 'b'
          : null
      : null;

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  useEffect(() => {
    if (!roomId) return;

    let disposed = false;
    let attempt = 0;
    let retryTimer: number | null = null;

    const connect = () => {
      if (disposed) return;
      const ws = new WebSocket(getWsUrl(roomId));
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        attempt = 0;
        setConnected(true);
        setReconnecting(false);

        const joinMsg: ClientMessage = {
          type: 'join',
          roomId,
          name: nameRef.current || 'Jogador',
          playerToken: getRoomToken(roomId),
        };
        ws.send(JSON.stringify(joinMsg));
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
            setClientId(msg.clientId);
            setRoomState(msg.state);
            setClockOffsetMs(msg.state.serverNow - Date.now());
            break;

          case 'state':
            setRoomState(msg.state);
            setClockOffsetMs(msg.state.serverNow - Date.now());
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
            setLastError(msg.message);
            window.setTimeout(() => {
              setLastError((cur) => (cur === msg.message ? null : cur));
            }, 4000);
            break;
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setConnected(false);
        setReconnecting(true);
        const delay = Math.min(8000, 600 * Math.pow(1.6, attempt++));
        retryTimer = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      disposed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [roomId]);

  const clearError = useCallback(() => setLastError(null), []);
  const sit = useCallback((color: Color) => send({ type: 'sit', color }), [send]);
  const stand = useCallback(() => send({ type: 'stand' }), [send]);
  const setReady = useCallback((ready: boolean) => send({ type: 'ready', ready }), [send]);
  const updateConfig = useCallback(
    (patch: {
      timeControl?: Partial<TimeControlConfig>;
      modeId?: GameModeId;
      customFen?: string;
    }) => send({ type: 'update-config', ...patch }),
    [send]
  );
  const sendMove = useCallback(
    (from: string, to: string, promotion?: Exclude<PieceSymbol, 'p' | 'k'>) =>
      send({ type: 'move', from, to, promotion }),
    [send]
  );
  const resign = useCallback(() => send({ type: 'resign' }), [send]);
  const offerDraw = useCallback(() => send({ type: 'draw-offer' }), [send]);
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

  return {
    connected,
    reconnecting,
    clientId,
    mySeat,
    roomState,
    clockOffsetMs,
    lastError,
    clearError,
    floatingEmotes,
    peerH2h,
    sit,
    stand,
    setReady,
    updateConfig,
    sendMove,
    resign,
    offerDraw,
    requestRematch,
    placeBet,
    cheer,
    sendEmote,
    shareH2h,
  };
}
