/** Two players. Cho (楚, green) and Han (漢, red). Cho moves first (an advantage),
 *  so Han receives a 1.5-point handicap (deom) at scoring time. */
export type Side = 'cho' | 'han';

/** Piece kinds, single-letter codes.
 *  G general, A guard (advisor/士), E elephant (象), H horse (馬),
 *  R chariot (車), C cannon (包), S soldier (卒/兵). */
export type PieceType = 'G' | 'A' | 'E' | 'H' | 'R' | 'C' | 'S';

export interface Piece {
  readonly type: PieceType;
  readonly side: Side;
}

/** A board square index 0..89, computed as rank * 9 + file.
 *  file 0..8 (columns, left→right), rank 0..9 (rows, top→bottom).
 *  Cho starts at the top (small ranks), Han at the bottom (large ranks). */
export type Square = number;

/** A move from one square to another. A capture is implied when `to` holds an
 *  enemy piece. The pass move (한수쉼) is represented by {@link PASS_MOVE}. */
export interface Move {
  readonly from: Square;
  readonly to: Square;
}

/** The pass move: legal only when the side to move is NOT in check. */
export const PASS_MOVE: Move = { from: -1, to: -1 };

export function isPass(move: Move): boolean {
  return move.from < 0;
}

/** Horse/Elephant placement for one wing. 'MS' = horse then elephant (마상),
 *  'SM' = elephant then horse (상마) reading outward from the chariot. */
export type WingSetup = 'MS' | 'SM';

/** Opening setup: each side independently chooses the arrangement of its two
 *  wings. Index [leftWing, rightWing] as seen from that side. */
export interface Setup {
  readonly cho: readonly [WingSetup, WingSetup];
  readonly han: readonly [WingSetup, WingSetup];
}

export interface GameState {
  /** 90-length array; null = empty square. */
  readonly board: readonly (Piece | null)[];
  /** Side to move. */
  readonly turn: Side;
  /** Number of plies played so far. */
  readonly ply: number;
  /** The move that produced this state, or null for the initial position. */
  readonly lastMove: Move | null;
  /** Zobrist-like position keys seen so far (for repetition detection). */
  readonly history: readonly string[];
}

export type GameResult =
  | { readonly status: 'playing' }
  | { readonly status: 'checkmate'; readonly winner: Side }
  | { readonly status: 'repetition' } // draw
  | { readonly status: 'bikjang' }; // draw (facing generals)
