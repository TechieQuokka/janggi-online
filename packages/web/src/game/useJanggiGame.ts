import {
  PASS_MOVE,
  applyMove,
  canPass,
  createInitialState,
  findGeneral,
  gameResult,
  isInCheck,
  legalMoves,
  playableMoves,
  repeatsPosition,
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
  /** Transient message for the player (e.g. a blocked repetition), or null. */
  notice: string | null;
  /** Increments on reset/undo; pass to the board so it doesn't animate a jump. */
  generation: number;
  /** Number of plies that can be taken back. */
  undoDepth: number;
  /** Handle a click on a board intersection (human input). */
  clickSquare: (square: number) => void;
  /** Apply a move programmatically (e.g. from the AI or the network). */
  play: (move: Move) => void;
  pass: () => void;
  /** Take back `plies` moves (clamped to what's available). */
  undo: (plies?: number) => void;
  reset: () => void;
}

interface Past {
  state: GameState;
  lastMove: Move | null;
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
  const [past, setPast] = useState<Past[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>();
  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 2200);
  }, []);
  const boardRef = useRef(state.board);
  boardRef.current = state.board;
  const stateRef = useRef(state);
  stateRef.current = state;
  const lastMoveRef = useRef(lastMove);
  lastMoveRef.current = lastMove;
  const pastRef = useRef(past);
  pastRef.current = past;

  const result = useMemo(() => gameResult(state), [state]);
  const moves = useMemo(
    () => (result.status === 'playing' ? playableMoves(state) : []),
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
    setPast((p) => [...p, { state: stateRef.current, lastMove: lastMoveRef.current }]);
    setState((s) => applyMove(s, move));
    setLastMove(move);
    setSelected(null);
  }, []);

  const undo = useCallback((plies = 1) => {
    const p = pastRef.current;
    if (p.length === 0) return;
    const n = Math.min(plies, p.length);
    const target = p[p.length - n];
    setState(target.state);
    setLastMove(target.lastMove);
    setPast(p.slice(0, p.length - n));
    setSelected(null);
    setGeneration((g) => g + 1); // snap instead of animating the reverted move
  }, []);

  const clickSquare = useCallback(
    (square: number) => {
      if (result.status !== 'playing') return;
      if (controllable && !controllable(state)) return;

      if (selected != null) {
        if (legalTargets.has(square)) {
          play({ from: selected, to: square });
          return;
        }
        // Otherwise-legal move that is only blocked because it repeats a position.
        const blockedByRepeat =
          legalMoves(state.board, state.turn).some(
            (m) => m.from === selected && m.to === square,
          ) && repeatsPosition(state, { from: selected, to: square });
        if (blockedByRepeat) {
          flashNotice("Repetition isn't allowed");
          return; // keep the piece selected so the player can pick another point
        }
      }
      const piece = state.board[square];
      if (piece && piece.side === state.turn) setSelected(square);
      else setSelected(null);
    },
    [result, controllable, state, selected, legalTargets, play, flashNotice],
  );

  const pass = useCallback(() => {
    if (result.status === 'playing' && canPass(state)) play(PASS_MOVE);
  }, [result, state, play]);

  const reset = useCallback(() => {
    setState(createInitialState(setup));
    setSelected(null);
    setLastMove(null);
    setPast([]);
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
    notice,
    generation,
    undoDepth: past.length,
    clickSquare,
    play,
    pass,
    undo,
    reset,
  };
}
