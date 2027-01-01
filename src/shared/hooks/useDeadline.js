import { useEffect, useState } from 'react';
import { remainingMs, isExpired, elapsedFraction } from '../utils/deadline';

// Re-renders while a deadline is running so a countdown moves, and reports when
// it has passed. The arithmetic lives in shared/utils/deadline.js; all this owns
// is when to re-read the clock.
//
// Generalised from useRoomCore's grace countdown, whose two properties are the
// reason this exists rather than a bare setInterval in each screen:
//
//   1. The clock only runs while there is a live deadline. An idle round
//      shouldn't re-render every tick for the whole game.
//   2. A hidden tab has its timers throttled hard — Chrome drops to roughly one
//      wake-up a minute after a few minutes backgrounded — so a player coming
//      back from another app would stare at a frozen clock, and worse, an
//      *expired* round would not notice for up to a minute. Re-reading on
//      visibilitychange closes both gaps the instant they return.
//
// `offsetMs` is the server-clock correction (useRoomCore's serverOffset).
// Online passes it so every device agrees on the same instant; local play passes
// nothing, because there is only one clock to agree with.
//
// It wakes as each whole second passes and at the deadline itself, never on a
// fixed beat. A room hook calls this at the top of the whole round, so a wake is
// a redraw of everything on screen: at ten a second (every clock's rate until
// 2026-12-29) a countdown alone took 12 to 20% of a slowed phone's time, and
// AniDodge runs three. TimerBar glides between the seconds by itself.
//
// `tickMs` is for a screen that reads `fraction` or `remainingMs` as they move,
// which is AniFrame's zoom; its TimerBar then takes `exact`.
export function useDeadline(deadlineAt, { offsetMs = 0, windowMs = null, tickMs = null } = {}) {
  const [now, setNow] = useState(() => Date.now());

  const active = deadlineAt != null && Number.isFinite(deadlineAt);
  const expired = isExpired(deadlineAt, now + offsetMs);

  useEffect(() => {
    // Stop ticking once it has passed: the values below are all clamped, so
    // further reads cannot change anything a caller renders.
    if (!active || expired) return undefined;
    let timer;
    const tick = () => {
      clearTimeout(timer);
      const at = Date.now();
      setNow(at);
      const left = remainingMs(deadlineAt, at + offsetMs);
      if (left > 0) timer = setTimeout(tick, tickMs ?? (left % 1000 || 1000));
    };
    // Read once on the way in. The stored `now` is from whenever this component
    // last rendered, which for a deadline arriving over the network can be
    // meaningfully stale — and stale here means the bar starts full.
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [active, expired, tickMs, deadlineAt, offsetMs]);

  const corrected = now + offsetMs;
  const left = remainingMs(deadlineAt, corrected);
  return {
    remainingMs: left,
    // Never more than the window: a game's first clock is set a little ahead, so the match's title
    // card costs nobody time (utils/matchOpening.js), and a 30-second clock must not open on 32.
    secondsLeft: Math.ceil((windowMs ? Math.min(left, windowMs) : left) / 1000),
    expired,
    // Fraction elapsed, so a bar drains left-to-right as `1 - fraction`.
    // Derived from windowMs when given (the honest denominator) and from the
    // time left otherwise, which is all a caller without the window can know.
    fraction: windowMs
      ? elapsedFraction(deadlineAt - windowMs, windowMs, corrected)
      : (active && !expired ? 0 : 1),
  };
}
