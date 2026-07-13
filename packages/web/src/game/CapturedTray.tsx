import { PIECE_HANJA } from '@janggi/engine';
import type { CapturedPiece } from './captured.js';

/** A compact row of the pieces a player has captured, shown in their bar so the
 *  balance of the game reads at a glance. Empty until the first capture. */
export function CapturedTray({ pieces }: { pieces: CapturedPiece[] }) {
  if (pieces.length === 0) return null;
  return (
    <span className="captured-tray" aria-label="Captured pieces">
      {pieces.map((p, i) => (
        <span key={i} className={`cap-piece side-${p.side}`}>
          {PIECE_HANJA[p.side][p.type]}
        </span>
      ))}
    </span>
  );
}
