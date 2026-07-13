import type { Move, Piece, Side, WingSetup } from '@janggi/engine';

export type Mode = 'ranked' | 'casual';

/** Byo-yomi (Korean 초읽기) clock, as used by Kakao / Hangame / Netmarble Janggi:
 *  `main` free seconds, then `periods` overtime periods of `byoyomi` seconds each.
 *  A move completed within the current period keeps every period; letting a
 *  period's countdown expire consumes one; exhausting the last period is a loss
 *  on time. `{ main: 0, byoyomi: 0, periods: 0 }` means no time limit. */
export interface TimeControl {
  main: number;
  byoyomi: number;
  periods: number;
}

export const NO_LIMIT: TimeControl = { main: 0, byoyomi: 0, periods: 0 };
export const DEFAULT_TIME_CONTROL: TimeControl = { main: 600, byoyomi: 30, periods: 3 };

/** Presets a room host can pick from. */
export const TIME_PRESETS: readonly TimeControl[] = [
  { main: 300, byoyomi: 30, periods: 3 },
  { main: 600, byoyomi: 30, periods: 3 },
  { main: 1200, byoyomi: 30, periods: 3 },
  NO_LIMIT,
];

export function isNoLimit(tc: TimeControl): boolean {
  return tc.main <= 0 && tc.periods <= 0;
}

export function timeControlLabel(tc: TimeControl): string {
  if (isNoLimit(tc)) return 'No limit';
  const main = tc.main >= 60 ? `${Math.round(tc.main / 60)}m` : `${tc.main}s`;
  return `${main} + ${tc.byoyomi}s×${tc.periods}`;
}

/** Live per-side clock. While `inByoyomi` is false the side spends `mainMs` of
 *  free time; once it reaches zero they drop into byo-yomi with `periods` left. */
export interface SideClock {
  /** Free time remaining, ms. */
  mainMs: number;
  /** Overtime periods remaining. */
  periods: number;
  /** True once free time is spent and the side is counting a byo-yomi period. */
  inByoyomi: boolean;
  /** Remaining ms in the current byo-yomi period (full unless this side is to
   *  move and already in byo-yomi). Lets clients render the 초읽기 countdown. */
  periodMs: number;
}

export interface PlayerMeta {
  userId: string;
  nickname: string;
  rating: number;
  grade: string;
  connected: boolean;
  /** Waiting-room ready state (undefined while playing/ended). */
  ready?: boolean;
}

export type GameStatus = 'waiting' | 'playing' | 'ended';
export type RoomStatus = GameStatus;

/** Directory entry shown in the lobby room list. */
export interface RoomInfo {
  id: string;
  name: string;
  host: string;
  hostGrade: string;
  mode: Mode;
  timeControl: TimeControl;
  locked: boolean;
  status: RoomStatus;
  seats: { cho: string | null; han: string | null };
  spectators: number;
  /** True for rooms auto-created by quick-match. */
  quick: boolean;
  createdAt: number;
}

export const ROOM_NAME_MAX = 24;
export const ROOM_PASSWORD_MAX = 20;

export type EndReason =
  | 'checkmate'
  | 'resign'
  | 'timeout'
  | 'bikjang'
  | 'repetition'
  | 'disconnect';

/** Full authoritative snapshot the server pushes after every change. */
export interface GameSnapshot {
  board: readonly (Piece | null)[];
  turn: Side;
  ply: number;
  status: GameStatus;
  lastMove: Move | null;
  clocks: { cho: SideClock; han: SideClock };
  /** The room's time control, so clients can render byo-yomi countdowns. */
  timeControl: TimeControl;
  players: { cho: PlayerMeta | null; han: PlayerMeta | null };
  /** Present only when status === 'ended'. */
  result?: { winner: Side | null; reason: EndReason };
  /** The side this connection is playing, or null for spectators. */
  you: Side | null;
  /** Room metadata (absent only for legacy snapshots). */
  roomName?: string;
  hostUserId?: string | null;
  spectators?: number;
  /** Rematch votes while status === 'ended'. */
  rematch?: { cho: boolean; han: boolean };
  /** Side that has a pending take-back (무르기) request awaiting the opponent. */
  undoBy?: Side | null;
}

/* ----------------------------- Game socket ----------------------------- */

export type GameClientMessage =
  | { t: 'move'; from: number; to: number }
  | { t: 'pass' }
  | { t: 'resign' }
  | { t: 'chat'; text: string }
  | { t: 'resync' }
  | { t: 'sit'; side: Side }
  | { t: 'stand' }
  | { t: 'ready'; formation: [WingSetup, WingSetup] }
  | { t: 'unready' }
  | { t: 'rematch' }
  /** Ask the opponent to take back your last move (무르기). */
  | { t: 'undoRequest' }
  /** Answer a pending take-back request. */
  | { t: 'undoResponse'; accept: boolean };

export type GameServerMessage =
  | { t: 'state'; snapshot: GameSnapshot }
  | { t: 'chat'; from: string; side: Side | null; text: string; at: number }
  | { t: 'error'; message: string };

/* ----------------------------- Lobby socket ---------------------------- */

export type LobbyClientMessage =
  | { t: 'queue'; mode: Mode; timeControl?: TimeControl; formation?: [WingSetup, WingSetup] }
  | { t: 'cancelQueue' }
  | { t: 'chat'; text: string }
  | { t: 'createRoom'; name: string; mode: Mode; timeControl: TimeControl; password?: string };

export type LobbyServerMessage =
  | { t: 'matched'; gameId: string; side: Side }
  | { t: 'queued'; mode: Mode }
  | { t: 'lobbyChat'; from: string; text: string; at: number }
  | { t: 'online'; count: number }
  | { t: 'rooms'; rooms: RoomInfo[] }
  | { t: 'roomCreated'; roomId: string }
  | { t: 'error'; message: string };
