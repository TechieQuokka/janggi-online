import { Link } from 'react-router-dom';

export function Home() {
  return (
    <div className="page home">
      <header className="topbar">
        <span className="logo">Janggi 장기</span>
      </header>
      <main className="home-menu">
        <h1>Janggi Online</h1>
        <p className="subtitle">Korean chess, online.</p>
        <nav className="menu-cards">
          <Link className="card" to="/ai">
            <span className="card-title">Play AI</span>
            <span className="card-desc">Solo vs the computer</span>
          </Link>
          <Link className="card" to="/local">
            <span className="card-title">Local game</span>
            <span className="card-desc">Two players, one screen</span>
          </Link>
          <Link className="card" to="/online">
            <span className="card-title">Online</span>
            <span className="card-desc">Ranked · chat · grades</span>
          </Link>
        </nav>
      </main>
    </div>
  );
}
