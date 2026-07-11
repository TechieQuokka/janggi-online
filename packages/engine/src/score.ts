import type { Piece, PieceType, Side } from './types.js';

/** Standard Janggi point values used for deciding drawn games. */
export const PIECE_VALUE: Record<PieceType, number> = {
  R: 13, // chariot
  C: 7, // cannon
  H: 5, // horse
  E: 3, // elephant
  A: 3, // guard
  S: 2, // soldier
  G: 0, // general
};

/** Han's handicap (deom), added to Han's score because Cho moves first. */
export const HAN_DEOM = 1.5;

export function countPoints(board: readonly (Piece | null)[], side: Side): number {
  let total = 0;
  for (const piece of board) {
    if (piece && piece.side === side) total += PIECE_VALUE[piece.type];
  }
  if (side === 'han') total += HAN_DEOM;
  return total;
}

/** Both sides' scores for point-count adjudication. */
export function scores(board: readonly (Piece | null)[]): { cho: number; han: number } {
  return { cho: countPoints(board, 'cho'), han: countPoints(board, 'han') };
}
