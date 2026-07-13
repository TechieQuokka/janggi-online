import { BOARD_SIZE, fileOf, rankOf, sq } from './board.js';
import { findGeneral, isInCheck, legalMoves } from './moves.js';
import type {
  GameResult,
  GameState,
  Move,
  Piece,
  PieceType,
  Setup,
  Side,
  WingSetup,
} from './types.js';
import { isPass } from './types.js';

export const DEFAULT_SETUP: Setup = {
  cho: ['MS', 'MS'],
  han: ['MS', 'MS'],
};

function p(type: PieceType, side: Side): Piece {
  return { type, side };
}

/** Places one side's starting pieces onto `board` (mutating it). */
function placeSide(board: (Piece | null)[], side: Side, wings: readonly [WingSetup, WingSetup]) {
  const backRank = side === 'cho' ? 0 : 9;
  const genRank = side === 'cho' ? 1 : 8;
  const cannonRank = side === 'cho' ? 2 : 7;
  const soldierRank = side === 'cho' ? 3 : 6;

  // Chariots on the corners, guards beside the palace center, general in front.
  board[sq(0, backRank)] = p('R', side);
  board[sq(8, backRank)] = p('R', side);
  board[sq(3, backRank)] = p('A', side);
  board[sq(5, backRank)] = p('A', side);
  board[sq(4, genRank)] = p('G', side);

  // Wings, read outward→inward. 'MS' = horse outer, elephant inner.
  const [left, right] = wings;
  const wing = (setup: WingSetup): [PieceType, PieceType] =>
    setup === 'MS' ? ['H', 'E'] : ['E', 'H'];
  const [lOuter, lInner] = wing(left);
  const [rOuter, rInner] = wing(right);
  board[sq(1, backRank)] = p(lOuter, side);
  board[sq(2, backRank)] = p(lInner, side);
  board[sq(7, backRank)] = p(rOuter, side);
  board[sq(6, backRank)] = p(rInner, side);

  // Cannons and soldiers.
  board[sq(1, cannonRank)] = p('C', side);
  board[sq(7, cannonRank)] = p('C', side);
  for (const f of [0, 2, 4, 6, 8]) board[sq(f, soldierRank)] = p('S', side);
}

export function createInitialState(setup: Setup = DEFAULT_SETUP): GameState {
  const board: (Piece | null)[] = new Array(BOARD_SIZE).fill(null);
  placeSide(board, 'cho', setup.cho);
  placeSide(board, 'han', setup.han);
  const state: GameState = { board, turn: 'cho', ply: 0, lastMove: null, history: [] };
  return { ...state, history: [positionKey(state)] };
}

const CODE: Record<PieceType, string> = { G: 'g', A: 'a', E: 'e', H: 'h', R: 'r', C: 'c', S: 's' };

/** Compact key of board + side to move, for repetition detection. */
export function positionKey(state: GameState): string {
  let s = state.turn === 'cho' ? 'c' : 'h';
  for (let i = 0; i < state.board.length; i++) {
    const piece = state.board[i];
    if (!piece) {
      s += '.';
    } else {
      const c = CODE[piece.type];
      s += piece.side === 'cho' ? c : c.toUpperCase();
    }
  }
  return s;
}

export function opponent(side: Side): Side {
  return side === 'cho' ? 'han' : 'cho';
}

/** Applies a move (assumed legal) and returns the next immutable state. */
export function applyMove(state: GameState, move: Move): GameState {
  const turn = state.turn;
  let board = state.board;
  if (!isPass(move)) {
    const next = board.slice();
    next[move.to] = next[move.from];
    next[move.from] = null;
    board = next;
  }
  const nextState: GameState = {
    board,
    turn: opponent(turn),
    ply: state.ply + 1,
    lastMove: move,
    history: state.history,
  };
  return { ...nextState, history: [...state.history, positionKey(nextState)] };
}

/** True if both generals share a file with no pieces between them (bikjang). */
export function generalsFacing(board: readonly (Piece | null)[]): boolean {
  const g1 = findGeneral(board, 'cho');
  const g2 = findGeneral(board, 'han');
  if (g1 < 0 || g2 < 0) return false;
  if (fileOf(g1) !== fileOf(g2)) return false;
  const f = fileOf(g1);
  const [lo, hi] = g1 < g2 ? [rankOf(g1), rankOf(g2)] : [rankOf(g2), rankOf(g1)];
  for (let r = lo + 1; r < hi; r++) {
    if (board[sq(f, r)]) return false;
  }
  return true;
}

/** Repetition is not scored as a draw; instead the move that would repeat a
 *  position for the Nth time is forbidden. This is that threshold. */
export const REPETITION_LIMIT = 3;

/** How many times the position reached by playing `move` would have occurred. */
export function repetitionCountAfter(state: GameState, move: Move): number {
  const next = applyMove(state, move);
  const key = next.history[next.history.length - 1];
  let count = 0;
  for (const h of next.history) if (h === key) count++;
  return count;
}

/** True if `move` would repeat a position too many times, so it is disallowed. */
export function repeatsPosition(state: GameState, move: Move): boolean {
  return repetitionCountAfter(state, move) >= REPETITION_LIMIT;
}

/** Legal moves with forbidden repetitions removed. If *every* move would repeat
 *  (a genuinely forced position) they are all kept, so a side is never left with
 *  nothing to play. */
export function playableMoves(state: GameState): Move[] {
  const moves = legalMoves(state.board, state.turn);
  const open = moves.filter((m) => !repeatsPosition(state, m));
  return open.length > 0 ? open : moves;
}

/** Whether the side to move may legally pass (not allowed while in check). */
export function canPass(state: GameState): boolean {
  return !isInCheck(state.board, state.turn);
}

export function gameResult(state: GameState): GameResult {
  // Bikjang: a player facing the enemy general may pass instead of breaking it,
  // which draws the game. Merely facing is a legal, continuable position.
  if (state.lastMove && isPass(state.lastMove) && generalsFacing(state.board)) {
    return { status: 'bikjang' };
  }
  // Repetition is no longer a draw — repeating moves are forbidden up front (see
  // playableMoves / repeatsPosition), so play simply continues here.
  const moves = legalMoves(state.board, state.turn);
  if (moves.length === 0 && isInCheck(state.board, state.turn)) {
    return { status: 'checkmate', winner: opponent(state.turn) };
  }
  return { status: 'playing' };
}
