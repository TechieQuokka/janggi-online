import {
  PIECE_VALUE,
  applyMove,
  createInitialState,
  gameResult,
  isPass,
  legalMoves,
  type GameState,
  type Move,
} from '@janggi/engine';
import { useEffect, useState } from 'react';
import { BoardSvg } from '../board/BoardSvg.js';

const STEP_MS = 1700;
const MAX_PLIES = 44;

const EMPTY_TARGETS: ReadonlySet<number> = new Set();
const noop = () => {};

/** Picks a watchable demo move: takes a clearly good capture when one exists,
 *  otherwise develops a random piece to an empty point. Not strong play — just
 *  enough intent that the ambient game looks alive rather than random. */
function demoMove(state: GameState): Move | null {
  const moves = legalMoves(state.board, state.turn).filter((m) => !isPass(m));
  if (moves.length === 0) return null;

  let capture: Move | null = null;
  let captureValue = 0;
  for (const m of moves) {
    const target = state.board[m.to];
    if (target && PIECE_VALUE[target.type] > captureValue) {
      capture = m;
      captureValue = PIECE_VALUE[target.type];
    }
  }
  if (capture && captureValue >= 3) return capture;

  const quiet = moves.filter((m) => {
    const p = state.board[m.from];
    return p != null && p.type !== 'G' && state.board[m.to] == null;
  });
  const pool = quiet.length > 0 ? quiet : moves;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** A non-interactive board that slowly plays a looping demo game, used as the
 *  hero visual on the home screen. */
export function HeroBoard() {
  const [demo, setDemo] = useState(() => ({ state: createInitialState(), gen: 0 }));

  useEffect(() => {
    const timer = setInterval(() => {
      setDemo(({ state, gen }) => {
        const done = state.ply >= MAX_PLIES || gameResult(state).status !== 'playing';
        const move = done ? null : demoMove(state);
        if (move == null) return { state: createInitialState(), gen: gen + 1 };
        return { state: applyMove(state, move), gen };
      });
    }, STEP_MS);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="hero-board" aria-hidden>
      <BoardSvg
        board={demo.state.board}
        flipped={false}
        selected={null}
        legalTargets={EMPTY_TARGETS}
        lastMove={demo.state.lastMove}
        checkSquare={null}
        onSquareClick={noop}
        resetKey={demo.gen}
      />
    </div>
  );
}
