import { gradeOf } from '@janggi/protocol';
import { useEffect, useState } from 'react';
import { API_BASE } from '../online/config.js';

interface Row {
  nickname: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
}

const SHOW = 5;

/** Top ranked players, shown on the home screen. Renders nothing while the
 *  server is unreachable so a local-only session stays clean. */
export function RankingPreview() {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE}/api/ranking`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { ranking: Row[] }) => alive && setRows(d.ranking))
      .catch(() => alive && setRows(null));
    return () => {
      alive = false;
    };
  }, []);

  if (rows == null) return null;

  return (
    <section className="hanji-card ranking-card">
      <h2 className="card-heading">Top players</h2>
      {rows.length === 0 ? (
        <p className="ranking-empty">No ranked games yet — the board awaits its first master.</p>
      ) : (
        <ol className="ranking-list">
          {rows.slice(0, SHOW).map((r, i) => (
            <li key={r.nickname} className="ranking-row">
              <span className={`ranking-place p${i + 1}`}>{i + 1}</span>
              <span className="ranking-name">{r.nickname}</span>
              <span className="grade-badge">{gradeOf(r.rating)}</span>
              <span className="ranking-rating">{r.rating}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
