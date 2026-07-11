import type { Side, Square } from './types.js';

export const FILES = 9;
export const RANKS = 10;
export const BOARD_SIZE = FILES * RANKS; // 90

export function sq(file: number, rank: number): Square {
  return rank * FILES + file;
}
export function fileOf(s: Square): number {
  return s % FILES;
}
export function rankOf(s: Square): number {
  return Math.floor(s / FILES);
}
export function inBounds(file: number, rank: number): boolean {
  return file >= 0 && file < FILES && rank >= 0 && rank < RANKS;
}

/** Forward rank delta for a side's soldiers. Cho (top) advances down (+1);
 *  Han (bottom) advances up (-1). */
export function forwardDelta(side: Side): number {
  return side === 'cho' ? 1 : -1;
}

/** A square is inside a palace if its file is 3..5 and it is in either the top
 *  palace (ranks 0..2) or the bottom palace (ranks 7..9). */
export function inPalace(s: Square): boolean {
  const f = fileOf(s);
  const r = rankOf(s);
  return f >= 3 && f <= 5 && ((r >= 0 && r <= 2) || (r >= 7 && r <= 9));
}

/** Squares diagonally connected along the painted palace diagonals. Only each
 *  palace center connects diagonally to its four corners. */
export const DIAGONAL_NEIGHBORS: ReadonlyMap<Square, readonly Square[]> = (() => {
  const m = new Map<Square, Square[]>();
  const link = (center: Square, corners: Square[]) => {
    m.set(center, corners.slice());
    for (const c of corners) m.set(c, [center]);
  };
  // Top palace center (4,1); bottom palace center (4,8).
  link(sq(4, 1), [sq(3, 0), sq(5, 0), sq(3, 2), sq(5, 2)]);
  link(sq(4, 8), [sq(3, 7), sq(5, 7), sq(3, 9), sq(5, 9)]);
  return m;
})();

/** The two diagonal lines (each a 3-square sequence corner-center-corner) used
 *  for chariot/cannon sliding and jumping inside a palace. */
export const PALACE_DIAGONAL_LINES: readonly (readonly Square[])[] = [
  [sq(3, 0), sq(4, 1), sq(5, 2)],
  [sq(5, 0), sq(4, 1), sq(3, 2)],
  [sq(3, 7), sq(4, 8), sq(5, 9)],
  [sq(5, 7), sq(4, 8), sq(3, 9)],
];
