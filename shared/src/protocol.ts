import type {
  BetSettlement,
  ClockState,
  Color,
  EmoteEvent,
  GameModeId,
  GameResult,
  GameStatus,
  MoveRecord,
  PieceSymbol,
  PublicRoomState,
  TimeControlConfig,
} from './types.js';

export type ClientMessage =
  | { type: 'join'; roomId: string; name: string; playerToken?: string; password?: string }
  | { type: 'ping'; ts: number; latencyMs?: number }
  | { type: 'sit'; color: Color }
  | { type: 'stand' }
  | { type: 'ready'; ready: boolean }
  | {
      type: 'update-config';
      timeControl?: Partial<TimeControlConfig>;
      modeId?: GameModeId;
      customFen?: string;
      kingOfTable?: boolean;
      teamRelay?: boolean;
    }
  | {
      type: 'move';
      from: string;
      to: string;
      promotion?: Exclude<PieceSymbol, 'p' | 'k'>;
    }
  | { type: 'resign' }
  | { type: 'draw-offer' }
  | { type: 'takeback' }
  | { type: 'give-time' }
  | { type: 'toggle-assist'; enabled: boolean }
  | { type: 'rematch'; swapSides?: boolean }
  | { type: 'bet'; side: Color; amount: number }
  | { type: 'cheer'; side: Color | null }
  | {
      type: 'emote';
      emoji: string;
      text?: string;
      soundKind?: EmoteEvent['soundKind'];
    }
  | {
      type: 'h2h-share';
      rivalName: string;
      wins: number;
      losses: number;
      draws: number;
    };

export type ServerMessage =
  | {
      type: 'welcome';
      clientId: string;
      playerToken: string;
      seat: Color | null;
      state: PublicRoomState;
    }
  | {
      type: 'state';
      state: PublicRoomState;
    }
  | {
      /** Lightweight incremental delta broadcast on each move (>95% smaller than full state) */
      type: 'move-applied';
      move: MoveRecord;
      fen: string;
      turn: Color;
      clock: ClockState;
      drawOfferBy: Color | null;
      takebackOfferBy: Color | null;
      status: GameStatus;
      result: GameResult | null;
      lastSettlements: BetSettlement[];
      teamTurnIndex?: { w: number; b: number };
      activeTurnClientId?: string | null;
      serverNow: number;
    }
  | {
      type: 'auth-required';
      roomId: string;
      roomName: string;
      message: string;
    }
  | {
      type: 'pong';
      ts: number;
      serverNow: number;
    }
  | {
      /** Lightweight opponent connection-quality ping broadcast (~45 bytes) */
      type: 'seat-ping';
      whiteMs: number | null;
      blackMs: number | null;
    }
  | {
      type: 'emote';
      emote: EmoteEvent;
    }
  | {
      type: 'h2h-peer';
      fromClientId: string;
      fromName: string;
      rivalName: string;
      wins: number;
      losses: number;
      draws: number;
    }
  | {
      type: 'error';
      message: string;
    };
