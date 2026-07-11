import type { Move, Piece, Side, WingSetup } from '@janggi/engine';

export type Mode = 'ranked' | 'casual';

/** "mainSeconds+incrementSeconds" style clock, e.g. { main: 600, increment: 30 }. */
export interface TimeControl {
  main: number;
  increment: number;
}

export const DEFAULT_TIME_CONTROL: TimeControl = { main: 600, increment: 30 };

export interface PlayerMeta {
  userId: string;
  nickname: string;
  rating: number;
  grade: string;
  connected: boolean;
}

export type GameStatus = 'waiting' | 'playing' | 'ended';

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
  clocks: { cho: number; han: number };
  players: { cho: PlayerMeta | null; han: PlayerMeta | null };
  /** Present only when status === 'ended'. */
  result?: { winner: Side | null; reason: EndReason };
  /** The side this connection is playing, or null for spectators. */
  you: Side | null;
}

/* ----------------------------- Game socket ----------------------------- */

export type GameClientMessage =
  | { t: 'move'; from: number; to: number }
  | { t: 'pass' }
  | { t: 'resign' }
  | { t: 'chat'; text: string }
  | { t: 'resync' };

export type GameServerMessage =
  | { t: 'state'; snapshot: GameSnapshot }
  | { t: 'chat'; from: string; side: Side | null; text: string; at: number }
  | { t: 'error'; message: string };

/* ----------------------------- Lobby socket ---------------------------- */

export type LobbyClientMessage =
  | { t: 'queue'; mode: Mode; timeControl?: TimeControl; formation?: [WingSetup, WingSetup] }
  | { t: 'cancelQueue' }
  | { t: 'chat'; text: string };

export type LobbyServerMessage =
  | { t: 'matched'; gameId: string; side: Side }
  | { t: 'queued'; mode: Mode }
  | { t: 'lobbyChat'; from: string; text: string; at: number }
  | { t: 'online'; count: number }
  | { t: 'error'; message: string };
