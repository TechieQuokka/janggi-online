import { describe, expect, it } from 'vitest';
import {
  applyMove,
  canPass,
  createInitialState,
  findGeneral,
  gameResult,
  generalsFacing,
  isInCheck,
  legalMoves,
  PASS_MOVE,
  pseudoMoves,
  scores,
  sq,
  type Piece,
  type PieceType,
  type Side,
} from '../src/index.js';

function empty(): (Piece | null)[] {
  return new Array(90).fill(null);
}
function put(board: (Piece | null)[], file: number, rank: number, type: PieceType, side: Side) {
  board[sq(file, rank)] = { type, side };
}
/** Set of "to" squares reachable from a single piece on an otherwise-known board. */
function targets(board: (Piece | null)[], file: number, rank: number): Set<number> {
  return new Set(pseudoMoves(board, sq(file, rank)).map((m) => m.to));
}

describe('initial setup', () => {
  const s = createInitialState();
  it('places 16 pieces per side', () => {
    const cho = s.board.filter((p) => p?.side === 'cho').length;
    const han = s.board.filter((p) => p?.side === 'han').length;
    expect(cho).toBe(16);
    expect(han).toBe(16);
  });
  it('Cho moves first', () => {
    expect(s.turn).toBe('cho');
  });
  it('generals sit at palace centers', () => {
    expect(findGeneral(s.board, 'cho')).toBe(sq(4, 1));
    expect(findGeneral(s.board, 'han')).toBe(sq(4, 8));
  });
  it('is not check and allows a pass at the start', () => {
    expect(isInCheck(s.board, 'cho')).toBe(false);
    expect(canPass(s)).toBe(true);
  });
});

describe('chariot', () => {
  it('slides orthogonally and stops at pieces', () => {
    const b = empty();
    put(b, 4, 5, 'R', 'han');
    put(b, 4, 2, 'S', 'cho'); // enemy up the file
    put(b, 6, 5, 'S', 'han'); // own piece to the right
    const t = targets(b, 4, 5);
    expect(t.has(sq(4, 2))).toBe(true); // can capture enemy
    expect(t.has(sq(4, 1))).toBe(false); // cannot pass through it
    expect(t.has(sq(6, 5))).toBe(false); // blocked by own piece
    expect(t.has(sq(5, 5))).toBe(true);
  });
  it('slides along palace diagonals', () => {
    const b = empty();
    put(b, 3, 0, 'R', 'cho');
    const t = targets(b, 3, 0);
    expect(t.has(sq(4, 1))).toBe(true);
    expect(t.has(sq(5, 2))).toBe(true); // corner-to-corner through empty center
  });
});

describe('cannon', () => {
  it('needs exactly one screen to move or capture', () => {
    const b = empty();
    put(b, 4, 5, 'C', 'han');
    put(b, 4, 3, 'S', 'han'); // screen
    put(b, 4, 1, 'S', 'cho'); // target beyond screen
    const t = targets(b, 4, 5);
    expect(t.has(sq(4, 1))).toBe(true); // jump-capture
    expect(t.has(sq(4, 2))).toBe(true); // land on empty beyond screen
    expect(t.has(sq(4, 4))).toBe(false); // no screen yet in that gap
  });
  it('cannot jump over or capture another cannon', () => {
    const b = empty();
    put(b, 4, 5, 'C', 'han');
    put(b, 4, 3, 'C', 'cho'); // cannon cannot be a screen...
    put(b, 4, 1, 'S', 'cho');
    expect(targets(b, 4, 5).has(sq(4, 1))).toBe(false);

    const b2 = empty();
    put(b2, 4, 5, 'C', 'han');
    put(b2, 4, 3, 'S', 'han'); // valid screen
    put(b2, 4, 1, 'C', 'cho'); // ...and a cannon cannot be captured
    expect(targets(b2, 4, 5).has(sq(4, 1))).toBe(false);
  });
});

describe('horse and elephant blocking', () => {
  it('horse is blocked by a piece on its leg', () => {
    const b = empty();
    put(b, 4, 5, 'H', 'han');
    expect(targets(b, 4, 5).has(sq(5, 3))).toBe(true);
    put(b, 4, 4, 'S', 'cho'); // blocks the upward leg
    expect(targets(b, 4, 5).has(sq(5, 3))).toBe(false);
    expect(targets(b, 4, 5).has(sq(3, 3))).toBe(false);
  });
  it('elephant is blocked along its path', () => {
    const b = empty();
    put(b, 4, 5, 'E', 'han');
    expect(targets(b, 4, 5).has(sq(6, 2))).toBe(true);
    put(b, 5, 3, 'S', 'cho'); // blocks the diagonal segment of the path
    expect(targets(b, 4, 5).has(sq(6, 2))).toBe(false);
  });
});

describe('general and guard', () => {
  it('general stays in the palace and uses diagonals', () => {
    const b = empty();
    put(b, 4, 1, 'G', 'cho'); // palace center
    const t = targets(b, 4, 1);
    expect(t.has(sq(4, 0))).toBe(true);
    expect(t.has(sq(3, 0))).toBe(true); // diagonal
    expect(t.has(sq(4, 2))).toBe(true);
    expect(t.size).toBe(8);
  });
  it('general cannot leave the palace', () => {
    const b = empty();
    put(b, 3, 0, 'G', 'cho');
    const t = targets(b, 3, 0);
    expect(t.has(sq(2, 0))).toBe(false); // outside palace
    expect(t.has(sq(4, 0))).toBe(true);
    expect(t.has(sq(4, 1))).toBe(true); // diagonal to center
  });
});

describe('soldier', () => {
  it('moves forward and sideways but not back', () => {
    const b = empty();
    put(b, 4, 5, 'S', 'han'); // Han advances upward (rank -1)
    const t = targets(b, 4, 5);
    expect(t.has(sq(4, 4))).toBe(true);
    expect(t.has(sq(3, 5))).toBe(true);
    expect(t.has(sq(5, 5))).toBe(true);
    expect(t.has(sq(4, 6))).toBe(false); // backward
  });
});

describe('check and checkmate', () => {
  it('detects check', () => {
    const b = empty();
    put(b, 4, 8, 'G', 'han');
    put(b, 4, 3, 'R', 'cho'); // chariot down the open file
    expect(isInCheck(b, 'han')).toBe(true);
  });
  it('cannot pass while in check', () => {
    const b = empty();
    put(b, 4, 8, 'G', 'han');
    put(b, 4, 3, 'R', 'cho');
    const state = { board: b, turn: 'han' as Side, ply: 0, lastMove: null, history: [] };
    expect(canPass(state)).toBe(false);
  });
  it('recognizes a back-rank style checkmate', () => {
    const b = empty();
    // Han general boxed in its palace corner, attacked with no escape.
    put(b, 3, 9, 'G', 'han');
    put(b, 3, 0, 'R', 'cho'); // checks along file 3
    put(b, 4, 0, 'R', 'cho'); // covers file 4 escape
    const state = { board: b, turn: 'han' as Side, ply: 0, lastMove: null, history: [] };
    expect(isInCheck(b, 'han')).toBe(true);
    expect(legalMoves(b, 'han').length).toBe(0);
    expect(gameResult(state)).toEqual({ status: 'checkmate', winner: 'cho' });
  });
});

describe('bikjang and scoring', () => {
  it('detects facing generals on an open file', () => {
    const b = empty();
    put(b, 4, 1, 'G', 'cho');
    put(b, 4, 8, 'G', 'han');
    expect(generalsFacing(b)).toBe(true);
    put(b, 4, 5, 'S', 'han'); // interpose
    expect(generalsFacing(b)).toBe(false);
  });
  it('facing generals is not an automatic draw, but passing into it is', () => {
    const b = empty();
    put(b, 4, 1, 'G', 'cho');
    put(b, 4, 8, 'G', 'han');
    const state = { board: b, turn: 'han' as Side, ply: 0, lastMove: null, history: [] };
    // Merely facing: the game continues.
    expect(gameResult(state).status).toBe('playing');
    // The side to move passes instead of breaking it → bikjang draw.
    const passed = applyMove(state, PASS_MOVE);
    expect(gameResult(passed).status).toBe('bikjang');
  });
  it('gives Han the 1.5 handicap (deom) in the point count', () => {
    const b = empty();
    put(b, 4, 1, 'G', 'cho');
    put(b, 4, 8, 'G', 'han');
    put(b, 0, 0, 'R', 'cho'); // 13
    put(b, 0, 9, 'R', 'han'); // 13
    const s = scores(b);
    expect(s.han).toBe(13 + 1.5);
    expect(s.cho).toBe(13);
  });
});

describe('applyMove', () => {
  it('flips the turn immutably (Cho moves first)', () => {
    const s0 = createInitialState();
    const before = s0.board.slice();
    const s1 = applyMove(s0, legalMoves(s0.board, 'cho')[0]!);
    expect(s1.turn).toBe('han');
    expect(s0.board).toEqual(before); // original untouched
    expect(s1.ply).toBe(1);
    expect(s1.lastMove).not.toBeNull();
  });
});
