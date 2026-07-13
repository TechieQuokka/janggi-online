import { Link } from 'react-router-dom';
import { Brand } from '../ui/Brand.js';
import { HeroBoard } from '../ui/HeroBoard.js';
import { PieceIcon } from '../ui/PieceIcon.js';
import { ProfileCard } from '../ui/ProfileCard.js';
import { RankingPreview } from '../ui/RankingPreview.js';
import { UserChip } from '../ui/UserChip.js';

const MENU = [
  {
    to: '/ai',
    title: 'Play AI',
    desc: 'Solo vs the computer',
    icon: { side: 'cho', type: 'H' },
  },
  {
    to: '/local',
    title: 'Local game',
    desc: 'Two players, one screen',
    icon: { side: 'han', type: 'S' },
  },
  {
    to: '/online',
    title: 'Online arena',
    desc: 'Ranked · chat · grades',
    icon: { side: 'cho', type: 'R' },
  },
] as const;

export function Home() {
  return (
    <div className="page hall">
      <header className="topbar hall-topbar">
        <Brand />
        <span style={{ marginLeft: 'auto' }}>
          <UserChip />
        </span>
      </header>

      <main className="hall-main">
        <section className="hero">
          <div className="hero-copy">
            <h1 className="hero-title gold-text">將棋</h1>
            <p className="hero-name">Janggi Online</p>
            <p className="hero-sub">
              Cho and Han face each other across the river — the classic Korean game of
              generals, now in your browser.
            </p>
            <div className="hero-cta">
              <Link className="btn-gold big" to="/online">
                Play online
              </Link>
              <Link className="btn-wood" to="/ai">
                Challenge the AI
              </Link>
            </div>
          </div>
          <div className="hero-stage">
            <HeroBoard />
          </div>
        </section>

        <nav className="menu-cards">
          {MENU.map((m) => (
            <Link className="hanji-card menu-card" key={m.to} to={m.to}>
              <PieceIcon piece={m.icon} size={64} />
              <span className="card-title">{m.title}</span>
              <span className="card-desc">{m.desc}</span>
            </Link>
          ))}
        </nav>

        <section className="hall-lower">
          <ProfileCard />
          <RankingPreview />
        </section>
      </main>

      <footer className="hall-footer">
        <span aria-hidden>楚</span> Cho moves first · Han receives 1.5 points deom{' '}
        <span aria-hidden>漢</span>
      </footer>
    </div>
  );
}
