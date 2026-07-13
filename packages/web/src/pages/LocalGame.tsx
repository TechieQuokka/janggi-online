import type { Setup, WingSetup } from '@janggi/engine';
import { DEFAULT_TIME_CONTROL, type TimeControl } from '@janggi/protocol';
import { useState } from 'react';
import { FormationPicker } from '../game/FormationPicker.js';
import { DEFAULT_WINGS, buildSetup } from '../game/formations.js';
import { GameView } from '../game/GameView.js';
import { TimeControlPicker } from '../game/TimeControlPicker.js';
import { useJanggiGame } from '../game/useJanggiGame.js';
import { Brand } from '../ui/Brand.js';

function LocalBoard({
  setup,
  timeControl,
  onExit,
}: {
  setup: Setup;
  timeControl: TimeControl;
  onExit: () => void;
}) {
  const game = useJanggiGame(undefined, setup);
  const [flipped, setFlipped] = useState(false);
  return (
    <div className="page">
      <header className="topbar">
        <Brand />
        <span className="page-title">Local game (2 players)</span>
        <button style={{ marginLeft: 'auto' }} onClick={onExit}>
          Setup
        </button>
      </header>
      <GameView
        game={game}
        top={{ name: 'Player 2', side: 'cho' }}
        bottom={{ name: 'Player 1', side: 'han' }}
        flipped={flipped}
        onToggleFlip={() => setFlipped((f) => !f)}
        timeControl={timeControl}
        undo={{
          // Pass-and-play: taking back one move needs the other player's consent.
          canUndo: game.undoDepth > 0,
          requireApproval: true,
          onUndo: () => game.undo(1),
        }}
      />
    </div>
  );
}

export function LocalGame() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [cho, setCho] = useState<[WingSetup, WingSetup]>(DEFAULT_WINGS);
  const [han, setHan] = useState<[WingSetup, WingSetup]>(DEFAULT_WINGS);
  const [timeControl, setTimeControl] = useState<TimeControl>(DEFAULT_TIME_CONTROL);

  if (setup)
    return (
      <LocalBoard setup={setup} timeControl={timeControl} onExit={() => setSetup(null)} />
    );

  return (
    <div className="page hall">
      <header className="topbar hall-topbar">
        <Brand />
        <span className="page-title">Local game — choose formations</span>
      </header>
      <main className="setup-main">
        <section className="hanji-card setup-panel">
          <h1 className="setup-title">Local game</h1>
          <p className="setup-sub">Cho (楚) moves first; Han (漢) gets +1.5 points.</p>
          <FormationPicker label="Cho (楚)" value={cho} onChange={setCho} />
          <FormationPicker label="Han (漢)" value={han} onChange={setHan} />
          <TimeControlPicker value={timeControl} onChange={setTimeControl} />
          <button className="start-btn" onClick={() => setSetup(buildSetup(cho, han))}>
            Start
          </button>
        </section>
      </main>
    </div>
  );
}
