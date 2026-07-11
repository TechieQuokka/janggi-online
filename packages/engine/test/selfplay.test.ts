import { describe, expect, it } from 'vitest';
import {
  applyMove,
  canPass,
  createInitialState,
  gameResult,
  isInCheck,
  legalMoves,
  PASS_MOVE,
  type GameState,
} from '../src/index.js';

/** Deterministic PRNG so failures are reproducible. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function playRandomGame(seed: number): GameState {
  const rand = rng(seed);
  let state = createInitialState();
  for (let ply = 0; ply < 400; ply++) {
    const result = gameResult(state);
    if (result.status !== 'playing') break;
    const moves = legalMoves(state.board, state.turn);
    // Invariant: if there are no legal piece moves, the side must be allowed to pass.
    if (moves.length === 0) {
      expect(canPass(state)).toBe(true);
      state = applyMove(state, PASS_MOVE);
      continue;
    }
    const move = moves[Math.floor(rand() * moves.length)]!;
    const next = applyMove(state, move);
    // Invariant: a legal move never leaves the mover's own general in check.
    expect(isInCheck(next.board, state.turn)).toBe(false);
    state = next;
  }
  return state;
}

describe('random self-play stress test', () => {
  it('plays many games without crashing or violating invariants', () => {
    for (let seed = 1; seed <= 60; seed++) {
      expect(() => playRandomGame(seed)).not.toThrow();
    }
  });

  it('reaches decisive results sometimes (checkmate occurs)', () => {
    let checkmates = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const final = playRandomGame(seed);
      if (gameResult(final).status === 'checkmate') checkmates++;
    }
    expect(checkmates).toBeGreaterThan(0);
  });
});
