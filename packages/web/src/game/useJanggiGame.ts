import {
  PASS_MOVE,
  applyMove,
  canPass,
  createInitialState,
  findGeneral,
  gameResult,
  isInCheck,
  legalMoves,
  type GameState,
  type Move,
  type Setup,
} from '@janggi/engine';
import { useCallback, useMemo, useRef, useState } from 'react';
import { playCapture, playMove } from './sfx.js';

export interface JanggiGame {
  state: GameState;
  selected: number | null;
  legalTargets: ReadonlySet<number>;
  lastMove: Move | null;
  checkSquare: number | null;
  result: ReturnType<typeof gameResult>;
  canPass: boolean;
  /** Increments on reset; pass to the board so a new game doesn't animate. */
  generation: number;
  /** Handle a click on a board intersection (human input). */
  clickSquare: (square: number) => void;
  /** Apply a move programmatically (e.g. from the AI or the network). */
  play: (move: Move) => void;
  pass: () => void;
  reset: () => void;
}

/** `controllable` optionally locks a side (e.g. the AI's side is not clickable).
 *  `setup` chooses the opening formation; it stays fixed for the game's life. */
export function useJanggiGame(
  controllable?: (state: GameState) => boolean,
  setup?: Setup,
): JanggiGame {
  const [state, setState] = useState<GameState>(() => createInitialState(setup));
  const [selected, setSelected] = useState<number | null>(null);
  const [lastMove, setLastMove] = useState<Move | null>(null);
  const [generation, setGeneration] = useState(0);
  const boardRef = useRef(state.board);
  boardRef.current = state.board;

  const result = useMemo(() => gameResult(state), [state]);
  const moves = useMemo(
    () => (result.status === 'playing' ? legalMoves(state.board, state.turn) : []),
    [state, result],
  );
  const movesByFrom = useMemo(() => {
    const m = new Map<number, Move[]>();
    for (const mv of moves) {
      const list = m.get(mv.from) ?? [];
      list.push(mv);
      m.set(mv.from, list);
    }
    return m;
  }, [moves]);

  const legalTargets = useMemo(() => {
    if (selected == null) return new Set<number>();
    return new Set((movesByFrom.get(selected) ?? []).map((m) => m.to));
  }, [selected, movesByFrom]);

  const checkSquare = useMemo(
    () => (isInCheck(state.board, state.turn) ? findGeneral(state.board, state.turn) : null),
    [state],
  );

  const play = useCallback((move: Move) => {
    if (move.from >= 0) {
      (boardRef.current[move.to] != null ? playCapture : playMove)();
    }
    setState((s) => applyMove(s, move));
    setLastMove(move);
    setSelected(null);
  }, []);

  const clickSquare = useCallback(
    (square: number) => {
      if (result.status !== 'playing') return;
      if (controllable && !controllable(state)) return;

      if (selected != null && legalTargets.has(square)) {
        play({ from: selected, to: square });
        return;
      }
      const piece = state.board[square];
      if (piece && piece.side === state.turn) setSelected(square);
      else setSelected(null);
    },
    [result, controllable, state, selected, legalTargets, play],
  );

  const pass = useCallback(() => {
    if (result.status === 'playing' && canPass(state)) play(PASS_MOVE);
  }, [result, state, play]);

  const reset = useCallback(() => {
    setState(createInitialState(setup));
    setSelected(null);
    setLastMove(null);
    setGeneration((g) => g + 1);
  }, [setup]);

  return {
    state,
    selected,
    legalTargets,
    lastMove,
    checkSquare,
    result,
    canPass: result.status === 'playing' && canPass(state),
    generation,
    clickSquare,
    play,
    pass,
    reset,
  };
}
