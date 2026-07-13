import type { Piece } from '@janggi/engine';
import { PieceView } from '../board/Piece.js';

/** A single board piece rendered as a standalone decorative icon. */
export function PieceIcon({ piece, size = 56 }: { piece: Piece; size?: number }) {
  return (
    <svg viewBox="-46 -46 92 92" width={size} height={size} aria-hidden>
      <PieceView piece={piece} />
    </svg>
  );
}
