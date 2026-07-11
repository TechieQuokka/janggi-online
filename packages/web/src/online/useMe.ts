import { useEffect, useState } from 'react';
import { API_BASE } from './config.js';

export interface Me {
  id: string;
  nickname: string;
  avatar: string | null;
  rating: number;
  grade: string;
}

/** `undefined` = still loading, `null` = signed out, otherwise the user. */
export function useMe(): { me: Me | null | undefined; reload: () => void } {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE}/api/me`, { credentials: 'include' })
      .then((r) => r.json())
      .then((d: { user: Me | null }) => alive && setMe(d.user))
      .catch(() => alive && setMe(null));
    return () => {
      alive = false;
    };
  }, [nonce]);
  return { me, reload: () => setNonce((n) => n + 1) };
}
