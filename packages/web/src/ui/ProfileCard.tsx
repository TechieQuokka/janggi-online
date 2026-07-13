import { Link } from 'react-router-dom';
import { useMeContext } from '../online/MeContext.js';

/** The signed-in player's grade card (the gate guarantees a session). */
export function ProfileCard() {
  const { me } = useMeContext();
  if (!me) return null;

  return (
    <section className="hanji-card profile-card">
      <h2 className="card-heading">Your grade</h2>
      <div className="profile-row">
        {me.avatar ? <img className="profile-avatar" src={me.avatar} alt="" /> : null}
        <div className="profile-meta">
          <span className="profile-name">{me.nickname}</span>
          <span>
            <span className="grade-badge">{me.grade}</span>
            <span className="profile-rating">{me.rating}</span>
          </span>
        </div>
      </div>
      <Link className="btn-gold" to="/online">
        Play ranked
      </Link>
    </section>
  );
}
