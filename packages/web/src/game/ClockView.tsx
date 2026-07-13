import type { SideClock } from '@janggi/protocol';
import { mmss } from '../online/format.js';

/** Renders a live clock: free time as m:ss, or the byo-yomi countdown (초읽기)
 *  as a big seconds number plus a dot per remaining period. The caller passes a
 *  clock whose values are already extrapolated to "now". */
export function ClockView({ clock, active }: { clock: SideClock; active: boolean }) {
  if (clock.inByoyomi) {
    const secs = Math.ceil(clock.periodMs / 1000);
    const urgent = active && secs <= 5;
    return (
      <span className={`clock byoyomi ${urgent ? 'urgent' : ''}`} title="Byo-yomi (초읽기)">
        <span className="byo-secs">{secs}</span>
        <span className="byo-dots" aria-label={`${clock.periods} periods left`}>
          {'●'.repeat(Math.max(0, clock.periods))}
        </span>
      </span>
    );
  }
  return <span className="clock">{mmss(clock.mainMs)}</span>;
}
