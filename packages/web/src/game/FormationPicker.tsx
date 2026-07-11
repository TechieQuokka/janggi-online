import type { WingSetup } from '@janggi/engine';
import { FORMATIONS } from './formations.js';

interface Props {
  label: string;
  value: [WingSetup, WingSetup];
  onChange: (wings: [WingSetup, WingSetup]) => void;
}

function eq(a: [WingSetup, WingSetup], b: [WingSetup, WingSetup]) {
  return a[0] === b[0] && a[1] === b[1];
}

/** Lets a player choose their opening formation (포진). */
export function FormationPicker({ label, value, onChange }: Props) {
  return (
    <div className="setup-group">
      <label>{label} · Formation</label>
      <div className="choice-row wrap">
        {FORMATIONS.map((f) => (
          <button
            key={f.id}
            className={eq(f.wings, value) ? 'chosen' : ''}
            onClick={() => onChange(f.wings)}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );
}
