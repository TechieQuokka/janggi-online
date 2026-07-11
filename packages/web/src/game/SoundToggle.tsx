import { useState } from 'react';
import { isMuted, setMuted } from './sfx.js';

export function SoundToggle() {
  const [muted, setM] = useState(isMuted());
  return (
    <button
      onClick={() => {
        const next = !muted;
        setMuted(next);
        setM(next);
      }}
      title={muted ? 'Sound off' : 'Sound on'}
    >
      {muted ? '🔇 Sound' : '🔊 Sound'}
    </button>
  );
}
