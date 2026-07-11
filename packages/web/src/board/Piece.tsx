import { PIECE_HANJA, type Piece as PieceModel, type PieceType } from '@janggi/engine';
import { octagon } from './coords.js';

/** Relative piece sizes convey rank; chariot/cannon read large, soldiers small. */
const RADIUS: Record<PieceType, number> = {
  G: 40,
  R: 38,
  C: 38,
  H: 34,
  E: 34,
  A: 32,
  S: 30,
};

const COLORS = {
  cho: { stroke: '#1c6b3c', text: '#1c6b3c' },
  han: { stroke: '#b32020', text: '#b32020' },
} as const;

/** Warm amber halo marking the piece that just moved. It sits in the board's own
 *  wood palette so it blends with the scene; it stays distinct from the gold
 *  selection ring because this is a soft glow, not a solid outline. */
const LAST_MOVED_GLOW = '#ff8c1a';

/** The two armies are told apart by their distinct glyphs (Han uses traditional
 *  車馬兵漢, Cho the cursive-derived 车马卒楚) plus colour, so both sides share one
 *  clean block font. */
const GLYPH_FONT = "'Nanum Myeongjo', 'Noto Serif KR', 'Batang', 'SimSun', serif";

interface Props {
  piece: PieceModel;
  selected?: boolean;
  inCheck?: boolean;
  lastMoved?: boolean;
}

/** Drawn centred on the origin (0,0); the parent <g> translates it into place. */
export function PieceView({ piece, selected, inCheck, lastMoved }: Props) {
  const r = RADIUS[piece.type];
  const c = COLORS[piece.side];
  const glyph = PIECE_HANJA[piece.side][piece.type];
  return (
    <g style={{ pointerEvents: 'none' }}>
      {lastMoved && (
        <polygon
          points={octagon(0, 0, r + 3)}
          fill="none"
          stroke={LAST_MOVED_GLOW}
          strokeWidth={3}
          style={{ filter: `drop-shadow(0 0 4px ${LAST_MOVED_GLOW}) drop-shadow(0 0 8px ${LAST_MOVED_GLOW})` }}
        />
      )}
      <polygon
        points={octagon(0, 0, r)}
        fill={inCheck ? '#ffd0d0' : '#f0d9a8'}
        stroke={c.stroke}
        strokeWidth={selected ? 5 : 3}
      />
      <polygon points={octagon(0, 0, r - 6)} fill="none" stroke={c.stroke} strokeWidth={1.5} />
      <text
        x={0}
        y={0}
        fill={c.text}
        fontSize={r * 1.08}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily={GLYPH_FONT}
      >
        {glyph}
      </text>
      {selected && (
        <polygon points={octagon(0, 0, r + 5)} fill="none" stroke="#f2b100" strokeWidth={3} />
      )}
    </g>
  );
}
