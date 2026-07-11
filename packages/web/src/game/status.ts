import { scores, type GameState, type Side } from '@janggi/engine';
import type { gameResult } from '@janggi/engine';

const SIDE_LABEL: Record<Side, string> = { cho: 'Cho (楚)', han: 'Han (漢)' };

export function sideLabel(side: Side): string {
  return SIDE_LABEL[side];
}

export function resultText(result: ReturnType<typeof gameResult>, state: GameState): string {
  switch (result.status) {
    case 'playing':
      return `${SIDE_LABEL[state.turn]} to move`;
    case 'checkmate':
      return `Checkmate — ${SIDE_LABEL[result.winner]} wins`;
    case 'repetition':
      return 'Repetition — draw';
    case 'bikjang': {
      const s = scores(state.board);
      const winner = s.cho > s.han ? 'cho' : s.han > s.cho ? 'han' : null;
      const detail = winner ? `${SIDE_LABEL[winner]} leads on points` : 'tied on points';
      return `Bikjang — draw (points Cho ${s.cho} : ${s.han} Han, ${detail})`;
    }
  }
}
