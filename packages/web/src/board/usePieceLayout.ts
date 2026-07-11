import type { Piece } from '@janggi/engine';
import { useMemo, useRef } from 'react';

export interface PlacedPiece {
  id: string;
  square: number;
  piece: Piece;
}

/** Assigns each piece a stable id that follows it across moves, so the board can
 *  key pieces by identity (not by square) and animate the mover with a CSS
 *  transform transition. Reconciles by diffing against the previous board:
 *  an emptied square's piece id is inherited by the square the mover lands on. */
export function usePieceLayout(
  board: readonly (Piece | null)[],
  resetKey?: unknown,
): PlacedPiece[] {
  const ref = useRef<{
    board: readonly (Piece | null)[] | null;
    placed: PlacedPiece[];
    counter: number;
    resetKey: unknown;
  }>({ board: null, placed: [], counter: 0, resetKey: undefined });

  return useMemo(() => {
    const st = ref.current;
    // A new game (resetKey change) drops all identities so pieces re-mount at
    // their initial squares instead of animating from the finished position.
    if (st.resetKey !== resetKey) {
      st.board = null;
      st.placed = [];
      st.resetKey = resetKey;
    }
    if (st.board === board) return st.placed; // idempotent (StrictMode safe)

    const prev = st.placed;
    const prevBySquare = new Map(prev.map((p) => [p.square, p]));
    const used = new Set<string>();
    const result: PlacedPiece[] = [];
    const appeared: number[] = [];

    for (let sq = 0; sq < board.length; sq++) {
      const piece = board[sq];
      if (!piece) continue;
      const pv = prevBySquare.get(sq);
      if (pv && pv.piece.type === piece.type && pv.piece.side === piece.side) {
        result.push({ id: pv.id, square: sq, piece });
        used.add(pv.id);
      } else {
        appeared.push(sq);
      }
    }

    const disappeared = prev.filter((p) => !used.has(p.id));
    for (const sq of appeared) {
      const piece = board[sq]!;
      const idx = disappeared.findIndex(
        (d) => d.piece.type === piece.type && d.piece.side === piece.side,
      );
      let id: string;
      if (idx >= 0) {
        id = disappeared[idx]!.id;
        disappeared.splice(idx, 1);
      } else {
        id = `p${st.counter++}`;
      }
      result.push({ id, square: sq, piece });
    }

    st.board = board;
    st.placed = result;
    return result;
  }, [board, resetKey]);
}
