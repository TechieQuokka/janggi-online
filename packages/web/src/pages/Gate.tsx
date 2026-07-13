import { useCallback, useState } from 'react';
import { LOGIN_URL } from '../online/config.js';
import { Brand } from '../ui/Brand.js';
import { HeroBoard } from '../ui/HeroBoard.js';
import { Turnstile } from '../ui/Turnstile.js';

/** The members-only front door. Everything behind it requires a session, so
 *  this screen sells the game (live board) and runs the bot check before
 *  handing the visitor to Google sign-in. */
export function Gate() {
  const [token, setToken] = useState<string | null>(null);
  const onToken = useCallback((t: string | null) => setToken(t), []);
  const botCheckFailed = new URLSearchParams(location.search).get('auth') === 'bot_check_failed';

  const signIn = () => {
    if (!token) return;
    location.href = `${LOGIN_URL}?cf_turnstile=${encodeURIComponent(token)}`;
  };

  return (
    <div className="page hall">
      <header className="topbar hall-topbar">
        <Brand />
      </header>

      <main className="hall-main gate-main">
        <section className="hero">
          <div className="hero-copy">
            <h1 className="hero-title gold-text">將棋</h1>
            <p className="hero-name">Janggi Online</p>
            <p className="hero-sub">
              Cho and Han face each other across the river — the classic Korean game of
              generals. Members only: sign in to enter the hall.
            </p>
            <section className="hanji-card gate-card">
              <h2 className="card-heading">Enter the hall</h2>
              <p className="gate-note">
                Play the AI, share a board with a friend, or fight for a grade online. A
                quick check keeps bots out.
              </p>
              {botCheckFailed && (
                <p className="gate-error">The bot check did not pass — please try again.</p>
              )}
              <Turnstile onToken={onToken} />
              <button className="btn-gold big" disabled={!token} onClick={signIn}>
                Continue with Google
              </button>
            </section>
          </div>
          <div className="hero-stage">
            <HeroBoard />
          </div>
        </section>
      </main>

      <footer className="hall-footer">
        <span aria-hidden>楚</span> Cho moves first · Han receives 1.5 points deom{' '}
        <span aria-hidden>漢</span>
      </footer>
    </div>
  );
}
