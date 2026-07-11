import { PIECE_VALUE, rankOf, type Piece, type Side } from '@janggi/engine';

/** Static evaluation from `side`'s perspective (positive = good for `side`).
 *  Material dominates; a small soldier-advancement term encourages progress. */
export function evaluate(board: readonly (Piece | null)[], side: Side): number {
  let score = 0;
  for (let s = 0; s < board.length; s++) {
    const piece = board[s];
    if (!piece) continue;
    const sign = piece.side === side ? 1 : -1;
    let v = PIECE_VALUE[piece.type] * 100;
    if (piece.type === 'S') {
      // Reward soldiers that have advanced toward the enemy back rank.
      const advanced = piece.side === 'cho' ? rankOf(s) : 9 - rankOf(s);
      v += advanced * 4;
    }
    score += sign * v;
  }
  return score;
}
