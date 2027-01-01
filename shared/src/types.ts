export type Color = 'w' | 'b';
export type PieceSymbol = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type BoardOrientation = 'white' | 'black' | 'side';
export type AnnotationColor = 'red' | 'blue' | 'green';

export type GameModeId =
  | 'classic'
  | 'chess960'
  | 'king-of-the-hill'
  | 'fog-of-war'
  | 'horde'
  | 'all-queens'
  | 'all-pawns'
  | 'knights-chaos'
  | 'custom';

export interface GameModePreset {
  id: Exclude<GameModeId, 'custom'>;
  name: string;
  shortLabel: string;
  description: string;
  fen: string;
}

export interface TimeControlConfig {
  /** Initial time per player in milliseconds (ignored if unlimited = true) */
  initialMs: number;
  /** Increment added after each move in milliseconds */
  incrementMs: number;
  /** Play without clock */
  unlimited: boolean;
  /** Per-move shot clock (resets back to initialMs on every turn — great for 15s Squad 3v3!) */
  perMove?: boolean;
}

export interface ClockState {
  whiteMs: number;
  blackMs: number;
  /** Timestamp (ms) when the active player's clock started ticking */
  turnStartedAt: number | null;
  running: boolean;
}

export interface PieceOnSquare {
  square: string;
  type: PieceSymbol;
  color: Color;
}

export interface MoveRecord {
  ply: number;
  from: string;
  to: string;
  san: string;
  color: Color;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  fenAfter: string;
  timestamp: number;
}

export interface SeatRecord {
  clientId: string;
  name: string;
  tokenHash: string;
  ready: boolean;
  connected: boolean;
  /** Last reported one-way latency in ms for opponent connection indicator */
  latencyMs?: number | null;
}

export interface PublicSeat {
  clientId: string;
  name: string;
  ready: boolean;
  connected: boolean;
  latencyMs?: number | null;
}

export interface SpectatorRecord {
  clientId: string;
  name: string;
  cheeringFor: Color | null;
}

export interface BetEntry {
  clientId: string;
  name: string;
  side: Color;
  amount: number;
}

export interface BetSettlement {
  clientId: string;
  side: Color;
  staked: number;
  payout: number;
  net: number;
}

export type GameStatus = 'lobby' | 'playing' | 'finished';

export type GameEndReason =
  | 'checkmate'
  | 'king-of-the-hill'
  | 'timeout'
  | 'resign'
  | 'stalemate'
  | 'threefold'
  | 'insufficient'
  | 'fifty-move'
  | 'draw-agreement';

export interface GameResult {
  winner: Color | 'draw';
  reason: GameEndReason;
  finishedAt: number;
}

export interface RoomConfig {
  timeControl: TimeControlConfig;
  modeId: GameModeId;
  startFen: string;
  /** Optional "Rei da Mesa" (Winner Stays) queue rotation — OFF by default */
  kingOfTable?: boolean;
  /** Optional Squad Relay mode (up to 3v3 = 6 players alternating moves on the same board!) — OFF by default */
  teamRelay?: boolean;
}

export interface HeadToHeadSummary {
  whiteName: string;
  blackName: string;
  whiteWins: number;
  blackWins: number;
  draws: number;
}

export interface RoomState {
  roomId: string;
  roomName: string;
  /** Room-salted SHA-256 hash when the creator set an optional password */
  passwordHash: string | null;
  status: GameStatus;
  config: RoomConfig;
  seats: {
    w: SeatRecord | null;
    b: SeatRecord | null;
  };
  /** Full team rosters for Squad Relay mode (up to 3 per side; seats.w/b always points to the active/captain member) */
  teamSeats?: {
    w: SeatRecord[];
    b: SeatRecord[];
  };
  /** Current active player index inside each team roster (cycles on every move in Squad Relay) */
  teamTurnIndex?: {
    w: number;
    b: number;
  };
  spectators: Record<string, SpectatorRecord>;
  fen: string;
  turn: Color;
  moves: MoveRecord[];
  clock: ClockState;
  drawOfferBy: Color | null;
  takebackOfferBy: Color | null;
  /** Mutual 2/2 Assisted Training approval (shows Eval Bar + Worst Move arrow live ONLY if BOTH approve!) */
  assistVotes?: {
    w: boolean;
    b: boolean;
  };
  /** Safe-lock tracking for +15s time gifts (count & last timestamp per color) */
  timeGifts?: {
    w: { count: number; lastAt: number };
    b: { count: number; lastAt: number };
  };
  rematchVotes: {
    w: boolean;
    b: boolean;
  };
  bets: Record<string, BetEntry>;
  lastSettlements: BetSettlement[];
  result: GameResult | null;
  createdAt: number;
}

export interface PublicRoomState {
  roomId: string;
  roomName: string;
  hasPassword: boolean;
  status: GameStatus;
  config: RoomConfig;
  seats: {
    w: PublicSeat | null;
    b: PublicSeat | null;
  };
  /** Team rosters (1v1 has 0..1 per side; Squad Relay 3v3 has 0..3 per side) */
  teamSeats: {
    w: PublicSeat[];
    b: PublicSeat[];
  };
  teamTurnIndex: {
    w: number;
    b: number;
  };
  /** Exact clientId allowed to move on the current turn */
  activeTurnClientId: string | null;
  spectators: SpectatorRecord[];
  fen: string;
  turn: Color;
  moves: MoveRecord[];
  clock: ClockState;
  drawOfferBy: Color | null;
  takebackOfferBy: Color | null;
  assistVotes: {
    w: boolean;
    b: boolean;
  };
  assistActive: boolean;
  timeGiftsRemaining: {
    w: number;
    b: number;
  };
  rematchVotes: {
    w: boolean;
    b: boolean;
  };
  bets: BetEntry[];
  lastSettlements: BetSettlement[];
  result: GameResult | null;
  serverNow: number;
}

export interface EmoteEvent {
  id: string;
  fromClientId: string;
  fromName: string;
  fromRole: Color | 'spectator';
  emoji: string;
  text?: string;
  soundKind?: 'laugh' | 'shock' | 'crown' | 'cry' | 'fire' | 'pop';
  timestamp: number;
}

export interface SquareMarker {
  square: string;
  color: AnnotationColor;
  locked: boolean;
}

export interface BoardArrow {
  id: string;
  from: string;
  to: string;
  color: AnnotationColor;
  locked: boolean;
  /** 1-based visual order so the player remembers calculation sequence */
  order: number;
  /** Optional custom badge text (e.g. '??' for Stockfish blunder or '!' for punishment) */
  label?: string;
  /** Optional dashed shaft style (e.g. opponent follow-up / punishment arrows) */
  dashed?: boolean;
}

export interface PremoveItem {
  from: string;
  to: string;
  promotion?: Exclude<PieceSymbol, 'p' | 'k'>;
}
