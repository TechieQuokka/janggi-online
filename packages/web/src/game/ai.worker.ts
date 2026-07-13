/// <reference lib="webworker" />
import { searchBestMove } from '@janggi/ai';
import type { Move, Piece, Side } from '@janggi/engine';

export interface AiRequest {
  id: number;
  board: readonly (Piece | null)[];
  turn: Side;
  depth: number;
  /** Root moves the AI may choose from (repetition-filtered on the main thread). */
  rootMoves?: readonly Move[];
}
export interface AiResponse {
  id: number;
  move: Move | null;
}

self.onmessage = (e: MessageEvent<AiRequest>) => {
  const { id, board, turn, depth, rootMoves } = e.data;
  const { move } = searchBestMove(board, turn, depth, rootMoves);
  (self as DedicatedWorkerGlobalScope).postMessage({ id, move } satisfies AiResponse);
};
