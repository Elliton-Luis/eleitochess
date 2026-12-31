import type {
  Color,
  EmoteEvent,
  GameModeId,
  PieceSymbol,
  PublicRoomState,
  TimeControlConfig,
} from './types.js';

export type ClientMessage =
  | { type: 'join'; roomId: string; name: string; playerToken?: string }
  | { type: 'sit'; color: Color }
  | { type: 'stand' }
  | { type: 'ready'; ready: boolean }
  | {
      type: 'update-config';
      timeControl?: Partial<TimeControlConfig>;
      modeId?: GameModeId;
      customFen?: string;
    }
  | {
      type: 'move';
      from: string;
      to: string;
      promotion?: Exclude<PieceSymbol, 'p' | 'k'>;
    }
  | { type: 'resign' }
  | { type: 'draw-offer' }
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
