import type { Piece as PieceModel } from '@janggi/engine';
import { useLayoutEffect, useRef } from 'react';
import { PieceView } from './Piece.js';

interface Props {
  x: number;
  y: number;
  /** Toggles when the board orientation flips; a flip repositions every piece
   *  and must NOT be animated as a move. */
  flipped: boolean;
  piece: PieceModel;
  selected?: boolean;
  inCheck?: boolean;
  lastMoved?: boolean;
}

const DURATION = 190; // ms
const PEAK_SCALE = 1.28; // how large the piece swells mid-flight (perspective)

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** A piece positioned by CSS transform. When its target square changes (a real
 *  move, not a board flip) it animates from the old point to the new one with a
 *  Web Animations API keyframe that also swells the piece at the midpoint, giving
 *  a "lift toward the viewer then set down" sense of depth. WAAPI is used instead
 *  of a CSS transition so the motion fires reliably on SVG groups. */
export function AnimatedPiece({ x, y, flipped, piece, selected, inCheck, lastMoved }: Props) {
  const ref = useRef<SVGGElement>(null);
  const prev = useRef<{ x: number; y: number } | null>(null);
  const prevFlipped = useRef(flipped);

  useLayoutEffect(() => {
    const el = ref.current;
    const from = prev.current;
    const flipChanged = prevFlipped.current !== flipped;
    prev.current = { x, y };
    prevFlipped.current = flipped;

    // First mount, a board flip, or no positional change: snap, don't animate.
    if (!el || !from || flipChanged || (from.x === x && from.y === y)) return;
    if (prefersReducedMotion() || typeof el.animate !== 'function') return;

    const midX = (from.x + x) / 2;
    const midY = (from.y + y) / 2;
    el.animate(
      [
        { transform: `translate(${from.x}px, ${from.y}px) scale(1)` },
        { transform: `translate(${midX}px, ${midY}px) scale(${PEAK_SCALE})`, offset: 0.5 },
        { transform: `translate(${x}px, ${y}px) scale(1)` },
      ],
      { duration: DURATION, easing: 'ease-in-out' },
    );
  }, [x, y, flipped]);

  return (
    <g ref={ref} style={{ transform: `translate(${x}px, ${y}px)` }}>
      <PieceView piece={piece} selected={selected} inCheck={inCheck} lastMoved={lastMoved} />
    </g>
  );
}
