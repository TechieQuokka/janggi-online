import { DIFFICULTY_DEPTH, type Difficulty } from '@janggi/ai';
import type { GameState, Setup, Side, WingSetup } from '@janggi/engine';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FormationPicker } from '../game/FormationPicker.js';
import { DEFAULT_WINGS, buildSetup, randomWings } from '../game/formations.js';
import { GameView } from '../game/GameView.js';
import { useAiOpponent } from '../game/useAiOpponent.js';
import { useJanggiGame } from '../game/useJanggiGame.js';

const DIFF_LABEL: Record<Difficulty, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };

interface Config {
  difficulty: Difficulty;
  humanSide: Side;
  setup: Setup;
}

function AiBoard({ config, onExit }: { config: Config; onExit: () => void }) {
  const humanSide = config.humanSide;
  const aiSide: Side = humanSide === 'han' ? 'cho' : 'han';
  const game = useJanggiGame((s: GameState) => s.turn === humanSide, config.setup);
  const { thinking } = useAiOpponent(game, aiSide, DIFFICULTY_DEPTH[config.difficulty]);

  const flipped = humanSide === 'cho'; // keep the human at the bottom
  return (
    <div className="page">
      <header className="topbar">
        <Link to="/" className="logo">
          Janggi
        </Link>
        <span className="page-title">
          AI · {DIFF_LABEL[config.difficulty]}
          {thinking ? ' · AI is thinking…' : ''}
        </span>
        <button style={{ marginLeft: 'auto' }} onClick={onExit}>
          Setup
        </button>
      </header>
      <GameView
        game={game}
        top={{ name: 'AI', side: aiSide }}
        bottom={{ name: 'You', side: humanSide }}
        flipped={flipped}
      />
    </div>
  );
}

export function AiGame() {
  const [config, setConfig] = useState<Config | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [humanSide, setHumanSide] = useState<Side>('cho');
  const [wings, setWings] = useState<[WingSetup, WingSetup]>(DEFAULT_WINGS);

  const start = useMemo(
    () => () => {
      const aiWings = randomWings();
      const setup =
        humanSide === 'cho' ? buildSetup(wings, aiWings) : buildSetup(aiWings, wings);
      setConfig({ difficulty, humanSide, setup });
    },
    [difficulty, humanSide, wings],
  );

  if (config) return <AiBoard config={config} onExit={() => setConfig(null)} />;

  return (
    <div className="page">
      <header className="topbar">
        <Link to="/" className="logo">
          Janggi
        </Link>
        <span className="page-title">AI game — setup</span>
      </header>
      <main className="home-menu">
        <h1>Play AI</h1>
        <div className="setup-group">
          <label>Difficulty</label>
          <div className="choice-row">
            {(Object.keys(DIFFICULTY_DEPTH) as Difficulty[]).map((d) => (
              <button
                key={d}
                className={difficulty === d ? 'chosen' : ''}
                onClick={() => setDifficulty(d)}
              >
                {DIFF_LABEL[d]}
              </button>
            ))}
          </div>
        </div>
        <div className="setup-group">
          <label>Your side</label>
          <div className="choice-row">
            <button className={humanSide === 'cho' ? 'chosen' : ''} onClick={() => setHumanSide('cho')}>
              Cho (楚) · first
            </button>
            <button className={humanSide === 'han' ? 'chosen' : ''} onClick={() => setHumanSide('han')}>
              Han (漢) · second
            </button>
          </div>
        </div>
        <FormationPicker label="Your" value={wings} onChange={setWings} />
        <button className="start-btn" onClick={start}>
          Start game
        </button>
      </main>
    </div>
  );
}
