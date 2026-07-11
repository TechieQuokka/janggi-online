import { fileOf, rankOf } from '@janggi/engine';

export const CELL = 90;
export const MARGIN = 60;
export const WIDTH = MARGIN * 2 + 8 * CELL; // 840
export const HEIGHT = MARGIN * 2 + 9 * CELL; // 930

export interface XY {
  x: number;
  y: number;
}

/** Intersection coordinate for a (file, rank), honouring board flip. Pieces sit
 *  on line intersections, so these are the piece centres too. */
export function pointOf(file: number, rank: number, flipped: boolean): XY {
  const f = flipped ? 8 - file : file;
  const r = flipped ? 9 - rank : rank;
  return { x: MARGIN + f * CELL, y: MARGIN + r * CELL };
}

export function squarePoint(square: number, flipped: boolean): XY {
  return pointOf(fileOf(square), rankOf(square), flipped);
}

/** Palace diagonal segments to stroke, as [fromFile, fromRank, toFile, toRank]. */
export const PALACE_DIAGONALS: readonly [number, number, number, number][] = [
  [3, 0, 5, 2],
  [5, 0, 3, 2],
  [3, 7, 5, 9],
  [5, 7, 3, 9],
];

/** Octagon points (SVG polygon string) of radius r centred at (cx, cy). */
export function octagon(cx: number, cy: number, r: number): string {
  const k = r * 0.414; // tan(22.5°)
  const pts: [number, number][] = [
    [cx - k, cy - r],
    [cx + k, cy - r],
    [cx + r, cy - k],
    [cx + r, cy + k],
    [cx + k, cy + r],
    [cx - k, cy + r],
    [cx - r, cy + k],
    [cx - r, cy - k],
  ];
  return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}
