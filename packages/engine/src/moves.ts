import {
  DIAGONAL_NEIGHBORS,
  PALACE_DIAGONAL_LINES,
  fileOf,
  forwardDelta,
  inBounds,
  inPalace,
  rankOf,
  sq,
} from './board.js';
import type { Move, Piece, Side, Square } from './types.js';

type Board = readonly (Piece | null)[];

const ORTHO: readonly (readonly [number, number])[] = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];

/** Horse: one orthogonal leg then one diagonal step. Blocked if the leg is
 *  occupied. */
const HORSE: readonly { d: [number, number]; leg: [number, number] }[] = [
  { d: [1, -2], leg: [0, -1] },
  { d: [-1, -2], leg: [0, -1] },
  { d: [1, 2], leg: [0, 1] },
  { d: [-1, 2], leg: [0, 1] },
  { d: [2, 1], leg: [1, 0] },
  { d: [2, -1], leg: [1, 0] },
  { d: [-2, 1], leg: [-1, 0] },
  { d: [-2, -1], leg: [-1, 0] },
];

/** Elephant: one orthogonal leg then two diagonal steps. Both intermediate
 *  squares must be empty. */
const ELEPHANT: readonly { d: [number, number]; blocks: [number, number][] }[] = [
  { d: [2, -3], blocks: [[0, -1], [1, -2]] },
  { d: [-2, -3], blocks: [[0, -1], [-1, -2]] },
  { d: [2, 3], blocks: [[0, 1], [1, 2]] },
  { d: [-2, 3], blocks: [[0, 1], [-1, 2]] },
  { d: [3, -2], blocks: [[1, 0], [2, -1]] },
  { d: [3, 2], blocks: [[1, 0], [2, 1]] },
  { d: [-3, -2], blocks: [[-1, 0], [-2, -1]] },
  { d: [-3, 2], blocks: [[-1, 0], [-2, 1]] },
];

/** Generates all pseudo-legal moves for the piece on `from` (ignores whether the
 *  move leaves the mover's own general in check). */
export function pseudoMoves(board: Board, from: Square): Move[] {
  const piece = board[from];
  if (!piece) return [];
  switch (piece.type) {
    case 'G':
    case 'A':
      return generalGuardMoves(board, from, piece.side);
    case 'S':
      return soldierMoves(board, from, piece.side);
    case 'R':
      return chariotMoves(board, from, piece.side);
    case 'C':
      return cannonMoves(board, from, piece.side);
    case 'H':
      return leaperMoves(board, from, piece.side, HORSE);
    case 'E':
      return elephantMoves(board, from, piece.side);
  }
}

function generalGuardMoves(board: Board, from: Square, side: Side): Move[] {
  const moves: Move[] = [];
  const f = fileOf(from);
  const r = rankOf(from);
  // Orthogonal steps that stay inside the palace.
  for (const [df, dr] of ORTHO) {
    const nf = f + df;
    const nr = r + dr;
    if (!inBounds(nf, nr)) continue;
    const to = sq(nf, nr);
    if (!inPalace(to)) continue;
    if (board[to]?.side === side) continue;
    moves.push({ from, to });
  }
  // Diagonal steps along painted palace lines.
  for (const to of DIAGONAL_NEIGHBORS.get(from) ?? []) {
    if (board[to]?.side === side) continue;
    moves.push({ from, to });
  }
  return moves;
}

function soldierMoves(board: Board, from: Square, side: Side): Move[] {
  const moves: Move[] = [];
  const f = fileOf(from);
  const r = rankOf(from);
  const fwd = forwardDelta(side);
  const steps: [number, number][] = [
    [0, fwd], // forward
    [-1, 0], // left
    [1, 0], // right
  ];
  for (const [df, dr] of steps) {
    const nf = f + df;
    const nr = r + dr;
    if (!inBounds(nf, nr)) continue;
    const to = sq(nf, nr);
    if (board[to]?.side === side) continue;
    moves.push({ from, to });
  }
  // Diagonal forward along palace lines (only inside a palace).
  for (const to of DIAGONAL_NEIGHBORS.get(from) ?? []) {
    if (rankOf(to) - r !== fwd) continue; // must advance
    if (board[to]?.side === side) continue;
    moves.push({ from, to });
  }
  return moves;
}

function chariotMoves(board: Board, from: Square, side: Side): Move[] {
  const moves: Move[] = [];
  const f = fileOf(from);
  const r = rankOf(from);
  // Orthogonal sliding.
  for (const [df, dr] of ORTHO) {
    let nf = f + df;
    let nr = r + dr;
    while (inBounds(nf, nr)) {
      const to = sq(nf, nr);
      const occ = board[to];
      if (!occ) {
        moves.push({ from, to });
      } else {
        if (occ.side !== side) moves.push({ from, to });
        break;
      }
      nf += df;
      nr += dr;
    }
  }
  // Diagonal sliding along palace lines.
  for (const line of PALACE_DIAGONAL_LINES) {
    const idx = line.indexOf(from);
    if (idx < 0) continue;
    for (const dir of [-1, 1]) {
      let i = idx + dir;
      while (i >= 0 && i < line.length) {
        const to = line[i]!;
        const occ = board[to];
        if (!occ) {
          moves.push({ from, to });
        } else {
          if (occ.side !== side) moves.push({ from, to });
          break;
        }
        i += dir;
      }
    }
  }
  return moves;
}

function cannonMoves(board: Board, from: Square, side: Side): Move[] {
  const moves: Move[] = [];
  const f = fileOf(from);
  const r = rankOf(from);
  // Orthogonal: jump over exactly one screen (which may not be a cannon);
  // land on empty or capture a non-cannon enemy.
  for (const [df, dr] of ORTHO) {
    let nf = f + df;
    let nr = r + dr;
    let screen: Piece | null = null;
    while (inBounds(nf, nr)) {
      const to = sq(nf, nr);
      const occ = board[to];
      if (!screen) {
        if (occ) {
          if (occ.type === 'C') break; // cannot use a cannon as a screen
          screen = occ;
        }
      } else {
        if (!occ) {
          moves.push({ from, to });
        } else {
          if (occ.type !== 'C' && occ.side !== side) moves.push({ from, to });
          break;
        }
      }
      nf += df;
      nr += dr;
    }
  }
  // Diagonal jump along a palace line: screen must sit on the palace center.
  for (const line of PALACE_DIAGONAL_LINES) {
    const idx = line.indexOf(from);
    if (idx !== 0 && idx !== 2) continue; // cannon must start on a corner
    const mid = line[1]!;
    const target = line[idx === 0 ? 2 : 0]!;
    const screen = board[mid];
    if (!screen || screen.type === 'C') continue;
    const occ = board[target];
    if (!occ) moves.push({ from, to: target });
    else if (occ.type !== 'C' && occ.side !== side) moves.push({ from, to: target });
  }
  return moves;
}

function leaperMoves(
  board: Board,
  from: Square,
  side: Side,
  table: readonly { d: [number, number]; leg: [number, number] }[],
): Move[] {
  const moves: Move[] = [];
  const f = fileOf(from);
  const r = rankOf(from);
  for (const { d, leg } of table) {
    const lf = f + leg[0];
    const lr = r + leg[1];
    if (!inBounds(lf, lr) || board[sq(lf, lr)]) continue; // leg blocked
    const nf = f + d[0];
    const nr = r + d[1];
    if (!inBounds(nf, nr)) continue;
    const to = sq(nf, nr);
    if (board[to]?.side === side) continue;
    moves.push({ from, to });
  }
  return moves;
}

function elephantMoves(board: Board, from: Square, side: Side): Move[] {
  const moves: Move[] = [];
  const f = fileOf(from);
  const r = rankOf(from);
  for (const { d, blocks } of ELEPHANT) {
    let blocked = false;
    for (const [bf, br] of blocks) {
      const cf = f + bf;
      const cr = r + br;
      if (!inBounds(cf, cr) || board[sq(cf, cr)]) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    const nf = f + d[0];
    const nr = r + d[1];
    if (!inBounds(nf, nr)) continue;
    const to = sq(nf, nr);
    if (board[to]?.side === side) continue;
    moves.push({ from, to });
  }
  return moves;
}

/** Finds the square of `side`'s general. Returns -1 if it has been captured. */
export function findGeneral(board: Board, side: Side): Square {
  for (let s = 0; s < board.length; s++) {
    const p = board[s];
    if (p && p.type === 'G' && p.side === side) return s;
  }
  return -1;
}

/** True if `side`'s general is currently attacked by any enemy piece. */
export function isInCheck(board: Board, side: Side): boolean {
  const king = findGeneral(board, side);
  if (king < 0) return true; // general already captured
  const enemy: Side = side === 'cho' ? 'han' : 'cho';
  for (let s = 0; s < board.length; s++) {
    const p = board[s];
    if (!p || p.side !== enemy) continue;
    for (const m of pseudoMoves(board, s)) {
      if (m.to === king) return true;
    }
  }
  return false;
}

function applyToBoard(board: Board, move: Move): (Piece | null)[] {
  const next = board.slice();
  next[move.to] = next[move.from];
  next[move.from] = null;
  return next;
}

/** All fully-legal moves for the side to move: pseudo-moves that do not leave
 *  the mover's own general in check. Does not include the pass move. */
export function legalMoves(board: Board, side: Side): Move[] {
  const result: Move[] = [];
  for (let s = 0; s < board.length; s++) {
    const p = board[s];
    if (!p || p.side !== side) continue;
    for (const m of pseudoMoves(board, s)) {
      const next = applyToBoard(board, m);
      if (!isInCheck(next, side)) result.push(m);
    }
  }
  return result;
}
