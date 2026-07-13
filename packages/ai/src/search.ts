import {
  PASS_MOVE,
  isInCheck,
  legalMoves,
  opponent,
  type Move,
  type Piece,
  type Side,
} from '@janggi/engine';
import { evaluate } from './evaluate.js';

const MATE = 1_000_000;

interface Node {
  board: readonly (Piece | null)[];
  turn: Side;
}

/** Applies a move without the history/repetition bookkeeping that the full
 *  engine `applyMove` does — search does not need it and this keeps nodes cheap. */
function step(node: Node, move: Move): Node {
  if (move.from < 0) return { board: node.board, turn: opponent(node.turn) };
  const board = node.board.slice();
  board[move.to] = board[move.from];
  board[move.from] = null;
  return { board, turn: opponent(node.turn) };
}

/** Orders captures before quiet moves to improve alpha-beta pruning. */
function orderMoves(board: readonly (Piece | null)[], moves: Move[]): Move[] {
  return moves.sort((a, b) => (board[b.to] ? 1 : 0) - (board[a.to] ? 1 : 0));
}

function negamax(node: Node, depth: number, alpha: number, beta: number): number {
  const moves = legalMoves(node.board, node.turn);
  if (moves.length === 0) {
    if (isInCheck(node.board, node.turn)) return -MATE - depth; // faster mate is better
    // Forced pass.
    if (depth === 0) return evaluate(node.board, node.turn);
    return -negamax(step(node, PASS_MOVE), depth - 1, -beta, -alpha);
  }
  if (depth === 0) return evaluate(node.board, node.turn);

  let best = -Infinity;
  for (const move of orderMoves(node.board, moves)) {
    const score = -negamax(step(node, move), depth - 1, -beta, -alpha);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export interface SearchResult {
  move: Move | null;
  score: number;
}

/** Picks the best move for the side to move at the given search depth.
 *  Returns {move:null} when the game is already over. `rootMoves`, when given,
 *  restricts the choices at the root (e.g. to exclude forbidden repetitions);
 *  the deeper search is unaffected. */
export function searchBestMove(
  board: readonly (Piece | null)[],
  turn: Side,
  depth: number,
  rootMoves?: readonly Move[],
): SearchResult {
  const node: Node = { board, turn };
  const base = rootMoves && rootMoves.length > 0 ? rootMoves.slice() : legalMoves(board, turn);
  const moves = orderMoves(board, base);
  if (moves.length === 0) {
    if (isInCheck(board, turn)) return { move: null, score: -MATE };
    return { move: PASS_MOVE, score: evaluate(board, turn) };
  }

  let bestMove = moves[0]!;
  let best = -Infinity;
  let alpha = -Infinity;
  const beta = Infinity;
  for (const move of moves) {
    const score = -negamax(step(node, move), depth - 1, -beta, -alpha);
    if (score > best) {
      best = score;
      bestMove = move;
    }
    if (best > alpha) alpha = best;
  }
  return { move: bestMove, score: best };
}
