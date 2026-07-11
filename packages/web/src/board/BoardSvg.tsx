import { type Move, type Piece } from '@janggi/engine';
import { CELL, HEIGHT, PALACE_DIAGONALS, WIDTH, pointOf, squarePoint } from './coords.js';
import { PieceView } from './Piece.js';
import { usePieceLayout } from './usePieceLayout.js';

interface Props {
  board: readonly (Piece | null)[];
  flipped: boolean;
  selected: number | null;
  legalTargets: ReadonlySet<number>;
  lastMove: Move | null;
  checkSquare: number | null;
  onSquareClick: (square: number) => void;
  /** Changing this drops piece identities (used on a new game) so the reset
   *  does not animate pieces flying from the finished position. */
  resetKey?: unknown;
}

const FILES = 9;
const RANKS = 10;

export function BoardSvg({
  board,
  flipped,
  selected,
  legalTargets,
  lastMove,
  checkSquare,
  onSquareClick,
  resetKey,
}: Props) {
  const placed = usePieceLayout(board, resetKey);

  const hLines = [];
  for (let r = 0; r < RANKS; r++) {
    const a = pointOf(0, r, flipped);
    const b = pointOf(8, r, flipped);
    hLines.push(<line key={`h${r}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />);
  }
  const vLines = [];
  for (let f = 0; f < FILES; f++) {
    const a = pointOf(f, 0, flipped);
    const b = pointOf(f, 9, flipped);
    vLines.push(<line key={`v${f}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />);
  }

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="board-svg"
      style={{ width: '100%', height: 'auto', touchAction: 'manipulation' }}
    >
      <rect x={0} y={0} width={WIDTH} height={HEIGHT} fill="#e8c07a" rx={12} />
      <g stroke="#5a3a12" strokeWidth={2}>
        {hLines}
        {vLines}
        {PALACE_DIAGONALS.map(([f1, r1, f2, r2], i) => {
          const a = pointOf(f1, r1, flipped);
          const b = pointOf(f2, r2, flipped);
          return <line key={`d${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
        })}
      </g>

      {/* last move marker */}
      {lastMove && lastMove.from >= 0 && (
        <>
          {[lastMove.from, lastMove.to].map((sqi) => {
            const pt = squarePoint(sqi, flipped);
            return (
              <rect
                key={`lm${sqi}`}
                x={pt.x - CELL / 2}
                y={pt.y - CELL / 2}
                width={CELL}
                height={CELL}
                fill="#f2b100"
                opacity={0.18}
              />
            );
          })}
        </>
      )}

      {/* pieces — keyed by stable identity, positioned by transform. The
          transition is always present so a moved piece's transform change
          animates (adding it only on the moving frame would not fire). */}
      {placed.map((p) => {
        const pt = squarePoint(p.square, flipped);
        return (
          <g
            key={p.id}
            style={{
              transform: `translate(${pt.x}px, ${pt.y}px)`,
              transition: 'transform 0.22s ease-out',
            }}
          >
            <PieceView piece={p.piece} selected={selected === p.square} inCheck={checkSquare === p.square} />
          </g>
        );
      })}

      {/* legal-move dots */}
      {[...legalTargets].map((sqi) => {
        const pt = squarePoint(sqi, flipped);
        const capture = board[sqi] != null;
        return capture ? (
          <circle
            key={`t${sqi}`}
            cx={pt.x}
            cy={pt.y}
            r={44}
            fill="none"
            stroke="#f2b100"
            strokeWidth={4}
            opacity={0.9}
            style={{ pointerEvents: 'none' }}
          />
        ) : (
          <circle
            key={`t${sqi}`}
            cx={pt.x}
            cy={pt.y}
            r={13}
            fill="#3a7d44"
            opacity={0.75}
            style={{ pointerEvents: 'none' }}
          />
        );
      })}

      {/* transparent click targets on every intersection */}
      {Array.from({ length: FILES * RANKS }, (_, sqi) => {
        const pt = squarePoint(sqi, flipped);
        return (
          <circle
            key={`c${sqi}`}
            cx={pt.x}
            cy={pt.y}
            r={CELL / 2}
            fill="transparent"
            style={{ cursor: 'pointer' }}
            onPointerDown={() => onSquareClick(sqi)}
          />
        );
      })}
    </svg>
  );
}
