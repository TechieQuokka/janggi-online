import {
  applyMove,
  createInitialState,
  gameResult,
  legalMoves,
  PIECE_VALUE,
  sq,
  type Piece,
  type PieceType,
  type Side,
} from '@janggi/engine';
import { describe, expect, it } from 'vitest';
import { searchBestMove } from '../src/index.js';

function put(b: (Piece | null)[], f: number, r: number, t: PieceType, side: Side) {
  b[sq(f, r)] = { type: t, side };
}

describe('search', () => {
  it('captures free material immediately at depth 2', () => {
    const b: (Piece | null)[] = new Array(90).fill(null);
    // Generals on different files so this is not a bikjang draw.
    put(b, 5, 8, 'G', 'han');
    put(b, 3, 1, 'G', 'cho');
    put(b, 0, 5, 'R', 'han'); // Han chariot
    put(b, 0, 2, 'H', 'cho'); // undefended enemy horse up the file
    const { move } = searchBestMove(b, 'han', 2);
    expect(move).not.toBeNull();
    expect(move!.to).toBe(sq(0, 2)); // grabs the horse
  });

  it('returns no move from a checkmated position', () => {
    const b: (Piece | null)[] = new Array(90).fill(null);
    put(b, 3, 9, 'G', 'han');
    put(b, 5, 1, 'G', 'cho'); // off files 3/4 so it neither blocks nor faces
    put(b, 3, 0, 'R', 'cho'); // checks along file 3
    put(b, 4, 0, 'R', 'cho'); // covers the file-4 escape
    const { move } = searchBestMove(b, 'han', 3);
    expect(move).toBeNull();
  });
});

describe('AI vs random', () => {
  function rng(seed: number) {
    let s = seed >>> 0;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0), s / 0x100000000);
  }

  const material = (board: Parameters<typeof searchBestMove>[0], side: Side) =>
    board.reduce((sum, p) => (p && p.side === side ? sum + PIECE_VALUE[p.type] : sum), 0);

  it('a depth-2 AI dominates a random mover (wins + material advantage)', () => {
    let aiWins = 0;
    let randWins = 0;
    let aiMaterial = 0;
    let randMaterial = 0;
    const games = 8;
    for (let g = 0; g < games; g++) {
      const rand = rng(g + 1);
      let state = createInitialState();
      const aiSide: Side = 'han'; // Cho (random mover) moves first; AI plays Han
      const oppSide: Side = 'cho';
      for (let ply = 0; ply < 300; ply++) {
        const res = gameResult(state);
        if (res.status !== 'playing') {
          if (res.status === 'checkmate') res.winner === aiSide ? aiWins++ : randWins++;
          break;
        }
        if (state.turn === aiSide) {
          const { move } = searchBestMove(state.board, state.turn, 2);
          if (!move) break;
          state = applyMove(state, move);
        } else {
          const moves = legalMoves(state.board, state.turn);
          if (moves.length === 0) {
            state = applyMove(state, { from: -1, to: -1 });
            continue;
          }
          state = applyMove(state, moves[Math.floor(rand() * moves.length)]!);
        }
      }
      aiMaterial += material(state.board, aiSide);
      randMaterial += material(state.board, oppSide);
    }
    expect(aiWins).toBeGreaterThan(randWins); // the AI is rarely the one mated
    expect(aiMaterial).toBeGreaterThan(randMaterial * 1.3); // and keeps far more material
  });
});
