import type { Side } from '@janggi/engine';
import { isNoLimit, type SideClock, type TimeControl } from '@janggi/protocol';
import { useEffect, useRef, useState } from 'react';

interface Stored {
  mainMs: number;
  periods: number;
  inByoyomi: boolean;
}

function initStored(tc: TimeControl): Stored {
  return { mainMs: tc.main * 1000, periods: tc.periods, inByoyomi: tc.main <= 0 && tc.periods > 0 };
}

function segmentMs(tc: TimeControl, c: Stored): number {
  return c.inByoyomi ? tc.byoyomi * 1000 : c.mainMs;
}

/** Client-side byo-yomi clocks for offline (AI / local) games, mirroring the
 *  server rules: free time then N overtime periods, a period expiry consumes one,
 *  exhausting the last one flags. Returns live per-side clocks for display, or
 *  null when there is no time limit. `resetKey` restarts the clocks (new game).
 *  `onFlag` fires once with the side that ran out. */
export function useGameClock(
  tc: TimeControl | null,
  turn: Side,
  running: boolean,
  resetKey: number,
  onFlag: (loser: Side) => void,
): { cho: SideClock; han: SideClock } | null {
  const clocks = useRef<{ cho: Stored; han: Stored } | null>(null);
  const segStart = useRef(Date.now());
  const flagged = useRef(false);
  const prevTurn = useRef(turn);
  const [, force] = useState(0);
  const rerender = () => force((n) => (n + 1) % 1_000_000);
  const onFlagRef = useRef(onFlag);
  onFlagRef.current = onFlag;

  const limited = tc !== null && !isNoLimit(tc);

  // (Re)initialise on a new game or a changed control.
  useEffect(() => {
    if (!limited || !tc) {
      clocks.current = null;
      return;
    }
    clocks.current = { cho: initStored(tc), han: initStored(tc) };
    segStart.current = Date.now();
    flagged.current = false;
    prevTurn.current = turn;
    rerender();
    // turn intentionally excluded: only reset on a new game / control.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tc, resetKey, limited]);

  // On a turn change, charge the mover for the time they spent.
  useEffect(() => {
    const c = clocks.current;
    if (!limited || !tc || !c) {
      prevTurn.current = turn;
      return;
    }
    if (prevTurn.current !== turn) {
      const mover = c[prevTurn.current];
      const elapsed = Date.now() - segStart.current;
      if (!mover.inByoyomi) {
        const remain = mover.mainMs - elapsed;
        if (remain > 0) mover.mainMs = remain;
        else {
          mover.mainMs = 0;
          mover.inByoyomi = true;
        }
      }
      // A move completed within a byo-yomi period keeps every period.
      segStart.current = Date.now();
      prevTurn.current = turn;
      rerender();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, limited]);

  // Tick the active side's segment and handle expiry.
  useEffect(() => {
    if (!limited || !tc || !running) return;
    const id = setInterval(() => {
      const c = clocks.current;
      if (!c || flagged.current) return;
      const active = c[turn];
      if (Date.now() - segStart.current >= segmentMs(tc, active)) {
        if (!active.inByoyomi) {
          active.mainMs = 0;
          if (active.periods > 0) {
            active.inByoyomi = true;
            segStart.current = Date.now();
          } else {
            flagged.current = true;
            onFlagRef.current(turn);
          }
        } else {
          active.periods -= 1;
          if (active.periods <= 0) {
            flagged.current = true;
            onFlagRef.current(turn);
          } else {
            segStart.current = Date.now();
          }
        }
      }
      rerender();
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, running, limited]);

  const c = clocks.current;
  if (!limited || !tc || !c) return null;
  const byoyomiMs = tc.byoyomi * 1000;
  const live = (side: Side): SideClock => {
    const s = c[side];
    const isActive = side === turn && running && !flagged.current;
    const elapsed = isActive ? Date.now() - segStart.current : 0;
    if (s.inByoyomi) {
      return { mainMs: 0, periods: s.periods, inByoyomi: true, periodMs: Math.max(0, byoyomiMs - elapsed) };
    }
    return {
      mainMs: Math.max(0, s.mainMs - elapsed),
      periods: s.periods,
      inByoyomi: false,
      periodMs: byoyomiMs,
    };
  };
  return { cho: live('cho'), han: live('han') };
}
