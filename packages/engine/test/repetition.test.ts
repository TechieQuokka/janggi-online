import { describe, expect, it } from 'vitest';
import {
  applyMove,
  createInitialState,
  gameResult,
  legalMoves,
  playableMoves,
  repeatsPosition,
  type GameState,
  type Move,
} from '../src/index.js';

function findReversible(state: GameState): { m: Move; rev: Move } | null {
  for (const m of legalMoves(state.board, state.turn)) {
    if (m.from < 0 || state.board[m.to] != null) continue; // skip pass/captures
    const next = applyMove(state, m);
    const rev = { from: m.to, to: m.from };
    // Reversible for the same side: it could move the piece back to its origin.
    if (legalMoves(next.board, state.turn).some((x) => x.from === rev.from && x.to === rev.to)) {
      return { m, rev };
    }
  }
  return null;
}

describe('repetition is blocked, not drawn', () => {
  it('forbids the move that would repeat a position a 3rd time', () => {
    let state = createInitialState();
    const cho = findReversible(state)!;
    state = applyMove(state, cho.m); // han to move
    const han = findReversible(state)!;
    state = applyMove(state, han.m); // cho
    state = applyMove(state, cho.rev); // han
    state = applyMove(state, han.rev); // cho — back to start (K0 count 2)
    // Cycle 2
    state = applyMove(state, cho.m);
    state = applyMove(state, han.m);
    state = applyMove(state, cho.rev); // han to move; han.rev would make K0 count 3

    expect(repeatsPosition(state, han.rev)).toBe(true);
    expect(playableMoves(state).some((x) => x.from === han.rev.from && x.to === han.rev.to)).toBe(
      false,
    );
    // The raw move is still "legal" (generation), just filtered out of playable.
    expect(legalMoves(state.board, state.turn).some((x) => x.from === han.rev.from)).toBe(true);
    // gameResult never reports a repetition draw.
    expect(gameResult(state).status).not.toBe('repetition');
  });
});
