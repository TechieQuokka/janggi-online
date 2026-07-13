import { TIME_PRESETS, timeControlLabel, type TimeControl } from '@janggi/protocol';

function sameTc(a: TimeControl, b: TimeControl): boolean {
  return a.main === b.main && a.byoyomi === b.byoyomi && a.periods === b.periods;
}

/** Preset chooser for the byo-yomi (초읽기) clock, matching the setup screens'
 *  labelled choice-row pattern. Includes the "No limit" preset. */
export function TimeControlPicker({
  value,
  onChange,
  label = 'Time limit',
}: {
  value: TimeControl;
  onChange: (tc: TimeControl) => void;
  label?: string;
}) {
  return (
    <div className="setup-group">
      <label>{label}</label>
      <div className="choice-row">
        {TIME_PRESETS.map((tc) => (
          <button
            key={timeControlLabel(tc)}
            className={sameTc(tc, value) ? 'chosen' : ''}
            onClick={() => onChange(tc)}
          >
            {timeControlLabel(tc)}
          </button>
        ))}
      </div>
    </div>
  );
}
