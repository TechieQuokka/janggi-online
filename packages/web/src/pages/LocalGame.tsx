import type { Setup, WingSetup } from '@janggi/engine';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FormationPicker } from '../game/FormationPicker.js';
import { DEFAULT_WINGS, buildSetup } from '../game/formations.js';
import { GameView } from '../game/GameView.js';
import { useJanggiGame } from '../game/useJanggiGame.js';

function LocalBoard({ setup, onExit }: { setup: Setup; onExit: () => void }) {
  const game = useJanggiGame(undefined, setup);
  const [flipped, setFlipped] = useState(false);
  return (
    <div className="page">
      <header className="topbar">
        <Link to="/" className="logo">
          Janggi
        </Link>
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
      />
    </div>
  );
}

export function LocalGame() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [cho, setCho] = useState<[WingSetup, WingSetup]>(DEFAULT_WINGS);
  const [han, setHan] = useState<[WingSetup, WingSetup]>(DEFAULT_WINGS);

  if (setup) return <LocalBoard setup={setup} onExit={() => setSetup(null)} />;

  return (
    <div className="page">
      <header className="topbar">
        <Link to="/" className="logo">
          Janggi
        </Link>
        <span className="page-title">Local game — choose formations</span>
      </header>
      <main className="home-menu">
        <h1>Local game</h1>
        <p className="subtitle">Cho (楚) moves first; Han (漢) gets +1.5 points.</p>
        <FormationPicker label="Cho (楚)" value={cho} onChange={setCho} />
        <FormationPicker label="Han (漢)" value={han} onChange={setHan} />
        <button className="start-btn" onClick={() => setSetup(buildSetup(cho, han))}>
          Start
        </button>
      </main>
    </div>
  );
}
