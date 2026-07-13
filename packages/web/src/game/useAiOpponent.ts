import { playableMoves, type Side } from '@janggi/engine';
import { useEffect, useRef, useState } from 'react';
import type { AiRequest, AiResponse } from './ai.worker.js';
import type { JanggiGame } from './useJanggiGame.js';

/** Drives the AI side of a game via a Web Worker so search never blocks the UI.
 *  Stale responses (from a previous ply) are ignored. */
export function useAiOpponent(game: JanggiGame, aiSide: Side, depth: number): { thinking: boolean } {
  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);
  const [thinking, setThinking] = useState(false);
  const playRef = useRef(game.play);
  playRef.current = game.play;

  useEffect(() => {
    const worker = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = (e: MessageEvent<AiResponse>) => {
      if (e.data.id !== reqIdRef.current) return; // stale
      setThinking(false);
      if (e.data.move) playRef.current(e.data.move);
    };
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  const isAiTurn = game.result.status === 'playing' && game.state.turn === aiSide;

  useEffect(() => {
    if (!isAiTurn || !workerRef.current) return;
    const id = ++reqIdRef.current;
    setThinking(true);
    // Let the AI choose only among non-repeating moves (repetition is forbidden).
    const req: AiRequest = {
      id,
      board: game.state.board,
      turn: game.state.turn,
      depth,
      rootMoves: playableMoves(game.state),
    };
    // Small delay so the human sees their own move land before the AI replies.
    const t = setTimeout(() => workerRef.current?.postMessage(req), 250);
    // Invalidate this request if the position changes first (e.g. a take-back),
    // so a late worker reply for the old position is never applied.
    return () => {
      clearTimeout(t);
      reqIdRef.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAiTurn, game.state, depth, aiSide]);

  return { thinking };
}
