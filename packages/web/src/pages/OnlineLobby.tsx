import type { WingSetup } from '@janggi/engine';
import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FormationPicker } from '../game/FormationPicker.js';
import { DEFAULT_WINGS } from '../game/formations.js';
import { Chat } from '../online/Chat.js';
import { LOGIN_URL, LOGOUT_URL } from '../online/config.js';
import { useLobby } from '../online/useLobby.js';
import { useMe } from '../online/useMe.js';

function LoggedInLobby() {
  const navigate = useNavigate();
  const [wings, setWings] = useState<[WingSetup, WingSetup]>(DEFAULT_WINGS);
  const onMatched = useCallback((gameId: string) => navigate(`/online/game/${gameId}`), [navigate]);
  const lobby = useLobby(onMatched);

  return (
    <div className="lobby-grid">
      <section className="lobby-card">
        <h2>Quick match</h2>
        <p className="muted">{lobby.online} online</p>
        <FormationPicker label="Your" value={wings} onChange={setWings} />
        {lobby.queuedMode ? (
          <>
            <p>Finding an opponent… ({lobby.queuedMode})</p>
            <button onClick={lobby.cancelQueue}>Cancel</button>
          </>
        ) : (
          <div className="controls">
            <button className="start-btn" onClick={() => lobby.queue('ranked', wings)}>
              Ranked
            </button>
            <button onClick={() => lobby.queue('casual', wings)}>Casual</button>
          </div>
        )}
      </section>
      <section className="lobby-card">
        <h2>Lobby chat</h2>
        <Chat lines={lobby.chat} onSend={lobby.sendChat} />
      </section>
    </div>
  );
}

export function OnlineLobby() {
  const { me } = useMe();
  return (
    <div className="page">
      <header className="topbar">
        <Link to="/" className="logo">
          Janggi
        </Link>
        <span className="page-title">Online</span>
        <span style={{ marginLeft: 'auto' }}>
          {me ? (
            <>
              <span className="grade-badge">{me.grade}</span> {me.nickname}{' '}
              <a href={LOGOUT_URL}>Sign out</a>
            </>
          ) : null}
        </span>
      </header>

      {me === undefined && <main className="home-menu">Loading…</main>}
      {me === null && (
        <main className="home-menu">
          <h1>Online play</h1>
          <p className="subtitle">Ranked play, chat and grades require signing in.</p>
          <a className="start-btn" href={LOGIN_URL}>
            Continue with Google
          </a>
        </main>
      )}
      {me && <LoggedInLobby />}
    </div>
  );
}
