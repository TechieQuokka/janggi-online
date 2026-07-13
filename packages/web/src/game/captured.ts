import type { Piece, PieceType, Side } from '@janggi/engine';

/** Men each side starts with (both armies are identical). */
const START_COUNTS: Record<PieceType, number> = { G: 1, R: 2, C: 2, H: 2, E: 2, A: 2, S: 5 };

/** Display order in the tray: heaviest first, soldiers last (the general is
 *  never captured, so it is omitted). */
const ORDER: readonly PieceType[] = ['R', 'C', 'H', 'E', 'A', 'S'];

export interface CapturedPiece {
  type: PieceType;
  /** The side the captured man belonged to (used only for its glyph/colour). */
  side: Side;
}

/** Pieces each side has captured — i.e. the opponent's men missing from the
 *  board — keyed by the capturing side. */
export function capturedByEach(board: readonly (Piece | null)[]): {
  cho: CapturedPiece[];
  han: CapturedPiece[];
} {
  const alive: Record<Side, Record<PieceType, number>> = {
    cho: { G: 0, R: 0, C: 0, H: 0, E: 0, A: 0, S: 0 },
    han: { G: 0, R: 0, C: 0, H: 0, E: 0, A: 0, S: 0 },
  };
  for (const p of board) if (p) alive[p.side][p.type]++;

  const missingOf = (owner: Side): CapturedPiece[] => {
    const out: CapturedPiece[] = [];
    for (const t of ORDER) {
      const gone = START_COUNTS[t] - alive[owner][t];
      for (let i = 0; i < gone; i++) out.push({ type: t, side: owner });
    }
    return out;
  };

  // Cho's trophies are Han's dead men, and vice versa.
  return { cho: missingOf('han'), han: missingOf('cho') };
}
