import { LOGOUT_URL } from '../online/config.js';
import { useMeContext } from '../online/MeContext.js';

/** Topbar session chip: grade badge, nickname and sign-out. */
export function UserChip() {
  const { me } = useMeContext();
  if (!me) return null;
  return (
    <span className="user-chip">
      <span className="grade-badge">{me.grade}</span>
      <span className="user-chip-name">{me.nickname}</span>
      <a className="user-chip-out" href={LOGOUT_URL}>
        Sign out
      </a>
    </span>
  );
}
