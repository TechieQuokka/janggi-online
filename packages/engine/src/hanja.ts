import type { PieceType, Side } from './types.js';

/** Glyph shown on each piece. Traditional Janggi distinguishes the two armies by
 *  calligraphy: Han (漢) uses the upright block script (haeseo, traditional forms),
 *  while Cho (楚) uses the cursive grass script (choseo) whose forms have settled
 *  into shapes matching the simplified characters — e.g. Cho's chariot is 车 and
 *  its horse 马. So each side gets a distinct glyph where one exists (車/车, 馬/马,
 *  兵/卒, 漢/楚); the rest share a glyph and are told apart by colour. */
export const PIECE_HANJA: Record<Side, Record<PieceType, string>> = {
  cho: { G: '楚', A: '士', E: '象', H: '马', R: '车', C: '包', S: '卒' },
  han: { G: '漢', A: '士', E: '象', H: '馬', R: '車', C: '包', S: '兵' },
};
