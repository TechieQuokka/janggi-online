import { scores, type Side } from '@janggi/engine';
import { BoardSvg } from '../board/BoardSvg.js';
import { SoundToggle } from './SoundToggle.js';
import { resultText, sideLabel } from './status.js';
import type { JanggiGame } from './useJanggiGame.js';

interface PlayerInfo {
  name: string;
  side: Side;
}

interface Props {
  game: JanggiGame;
  top: PlayerInfo;
  bottom: PlayerInfo;
  flipped: boolean;
  onToggleFlip?: () => void;
}

function PlayerBar({ info, active }: { info: PlayerInfo; active: boolean }) {
  return (
    <div className={`player-bar ${active ? 'active' : ''} side-${info.side}`}>
      <span className="dot" />
      <span className="player-name">{info.name}</span>
      <span className="player-side">{sideLabel(info.side)}</span>
    </div>
  );
}

export function GameView({ game, top, bottom, flipped, onToggleFlip }: Props) {
  const { state, result } = game;
  const s = scores(state.board);
  const over = result.status !== 'playing';

  return (
    <div className="game-layout">
      <div className="board-column">
        <PlayerBar info={top} active={!over && state.turn === top.side} />
        <div className="board-wrap">
          <BoardSvg
            board={state.board}
            flipped={flipped}
            selected={game.selected}
            legalTargets={game.legalTargets}
            lastMove={game.lastMove}
            checkSquare={game.checkSquare}
            onSquareClick={game.clickSquare}
            resetKey={game.generation}
          />
        </div>
        <PlayerBar info={bottom} active={!over && state.turn === bottom.side} />
      </div>

      <aside className="side-panel">
        <div className={`status ${over ? 'over' : ''}`}>{resultText(result, state)}</div>
        <div className="scoreline">
          Points · Cho {s.cho} : {s.han} Han
        </div>
        <div className="controls">
          <button onClick={game.pass} disabled={!game.canPass}>
            Pass
          </button>
          {onToggleFlip && <button onClick={onToggleFlip}>Flip board</button>}
          <SoundToggle />
          <button onClick={game.reset}>New game</button>
        </div>
        <p className="hint">Tap a piece to select it, then tap a highlighted point to move.</p>
      </aside>
    </div>
  );
}
