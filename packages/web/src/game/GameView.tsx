import { opponent, scores, type Side } from '@janggi/engine';
import type { SideClock, TimeControl } from '@janggi/protocol';
import { useEffect, useState } from 'react';
import { BoardSvg } from '../board/BoardSvg.js';
import { CapturedTray } from './CapturedTray.js';
import { capturedByEach, type CapturedPiece } from './captured.js';
import { ClockView } from './ClockView.js';
import { SoundToggle } from './SoundToggle.js';
import { resultText, sideLabel } from './status.js';
import { useGameClock } from './useGameClock.js';
import type { JanggiGame } from './useJanggiGame.js';

interface PlayerInfo {
  name: string;
  side: Side;
}

/** How take-back works for this mode. `requireApproval` gates the undo behind an
 *  in-app confirmation (the opponent's consent in local pass-and-play); AI play
 *  passes it as false for an unconditional take-back. */
interface UndoConfig {
  canUndo: boolean;
  requireApproval: boolean;
  onUndo: () => void;
}

interface Props {
  game: JanggiGame;
  top: PlayerInfo;
  bottom: PlayerInfo;
  flipped: boolean;
  onToggleFlip?: () => void;
  timeControl?: TimeControl | null;
  undo?: UndoConfig;
}

function PlayerBar({
  info,
  active,
  score,
  captured,
  clock,
}: {
  info: PlayerInfo;
  active: boolean;
  score: number;
  captured: CapturedPiece[];
  clock: SideClock | undefined;
}) {
  return (
    <div className={`player-bar ${active ? 'active' : ''} side-${info.side}`}>
      <span className="dot" />
      <span className="player-name">{info.name}</span>
      <span className="player-side">{sideLabel(info.side)}</span>
      <CapturedTray pieces={captured} />
      <span className="player-score" title="Points">
        {score}
      </span>
      {clock && <ClockView clock={clock} active={active} />}
    </div>
  );
}

export function GameView({ game, top, bottom, flipped, onToggleFlip, timeControl, undo }: Props) {
  const { state, result } = game;
  const s = scores(state.board);
  const captured = capturedByEach(state.board);
  const [panelOpen, setPanelOpen] = useState(false);
  const [askUndo, setAskUndo] = useState(false);
  const [flagged, setFlagged] = useState<Side | null>(null);
  const over = flagged !== null || result.status !== 'playing';

  const clocks = useGameClock(
    timeControl ?? null,
    state.turn,
    !over,
    game.generation,
    (loser) => setFlagged(loser),
  );

  // A new game clears any time-loss and closes the undo prompt.
  useEffect(() => {
    setFlagged(null);
    setAskUndo(false);
  }, [game.generation]);

  // Reveal controls automatically when the game ends (result to read + rematch).
  useEffect(() => {
    if (over) setPanelOpen(true);
  }, [over]);

  const status =
    flagged !== null
      ? `${sideLabel(opponent(flagged))} wins · timeout`
      : resultText(result, state);

  const requestUndo = () => {
    if (!undo) return;
    if (undo.requireApproval) setAskUndo(true);
    else undo.onUndo();
  };

  return (
    <div className="game-layout">
      <div className="board-column">
        <PlayerBar
          info={top}
          active={!over && state.turn === top.side}
          score={s[top.side]}
          captured={captured[top.side]}
          clock={clocks?.[top.side]}
        />
        <div className="board-wrap">
          <BoardSvg
            board={state.board}
            flipped={flipped}
            selected={game.selected}
            legalTargets={game.legalTargets}
            lastMove={game.lastMove}
            checkSquare={game.checkSquare}
            onSquareClick={(sq) => {
              if (!flagged) game.clickSquare(sq);
            }}
            resetKey={game.generation}
          />
        </div>
        <PlayerBar
          info={bottom}
          active={!over && state.turn === bottom.side}
          score={s[bottom.side]}
          captured={captured[bottom.side]}
          clock={clocks?.[bottom.side]}
        />
      </div>

      {game.notice && <div className="game-toast">{game.notice}</div>}

      <button className="panel-toggle" onClick={() => setPanelOpen(true)}>
        ☰ Menu
      </button>
      {panelOpen && (
        <button className="panel-scrim" aria-label="Close menu" onClick={() => setPanelOpen(false)} />
      )}
      <aside className={`side-panel ${panelOpen ? 'open' : ''}`}>
        <div className="panel-head">
          <span>Menu</span>
          <button className="panel-close" aria-label="Close" onClick={() => setPanelOpen(false)}>
            ×
          </button>
        </div>
        <div className={`status ${over ? 'over' : ''}`}>{status}</div>
        <div className="controls">
          <button onClick={game.pass} disabled={!game.canPass}>
            Pass
          </button>
          {undo && (
            <button onClick={requestUndo} disabled={!undo.canUndo || over || askUndo}>
              Undo (무르기)
            </button>
          )}
          {onToggleFlip && <button onClick={onToggleFlip}>Flip board</button>}
          <SoundToggle />
          <button onClick={game.reset}>New game</button>
        </div>
        {askUndo && undo && (
          <div className="undo-prompt">
            <p>Take back the last move? The other player must agree.</p>
            <div className="controls">
              <button
                className="start-btn"
                onClick={() => {
                  undo.onUndo();
                  setAskUndo(false);
                }}
              >
                Allow
              </button>
              <button onClick={() => setAskUndo(false)}>Cancel</button>
            </div>
          </div>
        )}
        <p className="hint">Tap a piece to select it, then tap a highlighted point to move.</p>
      </aside>
    </div>
  );
}
