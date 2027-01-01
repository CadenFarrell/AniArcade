import { useLayoutEffect, useRef } from 'react';
import Icon from './Icon';
import { useCountdownCue } from '../hooks/useSoundCue';
import { reducedMotion } from '../utils/motion';
// A draining countdown bar with the seconds beside it.
//
// Takes a *fraction remaining* and a seconds count rather than a deadline, so
// it stays a dumb presentational primitive and the clock lives in
// shared/hooks/useDeadline.js. Any screen can therefore drive it from a shared
// online deadline or a purely local one without the bar knowing which.
//
// The colour steps lime -> amber -> red on seconds left, not on fraction: five
// seconds is the same amount of panic whether the window was 10s or 60s, and
// the thresholds match the ones AniGuess's turn timer has always used so the
// two games' clocks feel like the same clock.
//
// Announced politely rather than assertively. A bar that re-announced every
// tick would talk over a screen-reader user for the entire round, so the live
// region carries only the coarse seconds and only while the clock is running.

// The last five seconds also change TEXTURE: the red fill takes a paper hatch.
// It used to be a widening glow, the one place glow carried information, and
// the job it did still needs doing — a countdown has to be noticed from across
// a room without being read. On paper the halo is gone, so the hatch does it,
// and it does it without relying on hue: a red-green colour-blind player sees
// the bar change pattern, not just shade.
function toneFor(secondsLeft) {
  if (secondsLeft > 10) return { bar: 'bg-pop-lime', text: 'text-pop-lime' };
  if (secondsLeft > 5) return { bar: 'bg-pop-amber', text: 'text-pop-amber' };
  return { bar: 'bg-pop-red hatch [--hatch:rgb(250_248_243/0.35)]', text: 'text-pop-red' };
}

const slid = (pct) => `translateX(${pct - 100}%)`;

export default function TimerBar({
  secondsLeft = 0,
  fraction = 0,
  paused = false,
  exact = false,
  label = 'Time left',
  className = '',
}) {
  // The last five seconds are heard as well as seen: every clock in the arcade
  // draws through here, so every one of them ticks the same way.
  useCountdownCue(secondsLeft, !paused);
  const tone = paused
    ? { bar: 'bg-wash-bar', text: 'text-fg-subtle' }
    : toneFor(secondsLeft);
  // `fraction` is elapsed; the bar shows what is left.
  const pct = Math.min(100, Math.max(0, (1 - fraction) * 100));

  // The clock wakes once a second (useDeadline), so between wakes the bar glides
  // to where the next one will find it, and is empty as the time runs out. An
  // animation from the real width each time, not a CSS transition: that would
  // also glide the refill when a new clock starts. `exact` is for a caller that
  // redraws the bar itself. Reduced motion gets the steps.
  //
  // The full-length fill SLIDES out of its box and never changes width: a moving
  // width is laid out and painted on every frame, which cost a slowed phone more
  // (48% of its time) than the ten redraws a second this replaced. A transform
  // is the graphics layer's job. Not a scale, which would squash the hatch.
  const bar = useRef(null);
  const glide = !exact && !paused && secondsLeft > 0;
  useLayoutEffect(() => {
    if (!glide || reducedMotion()) return undefined;
    const next = (pct * (secondsLeft - 1)) / secondsLeft;
    const run = bar.current?.animate?.(
      [{ transform: slid(pct) }, { transform: slid(next) }],
      { duration: 1000, fill: 'forwards' },
    );
    return () => run?.cancel();
  }, [glide, pct, secondsLeft]);

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div
        className="h-4 flex-1 overflow-hidden rounded-pop-sm border border-ink bg-surface-2"
        role="progressbar"
        aria-label={label}
        aria-valuenow={secondsLeft}
        aria-valuemin={0}
        aria-valuetext={paused ? 'Paused' : `${secondsLeft} seconds left`}
      >
        <div ref={bar} className={`h-full ${tone.bar}`} style={{ transform: slid(pct) }} />
      </div>
      <span
        className={`w-14 text-right font-display text-xl font-extrabold tabular-nums ${tone.text}`}
        aria-hidden="true"
      >
        {paused ? <Icon name="pause" /> : `${secondsLeft}s`}
      </span>
      <span className="sr-only" aria-live="polite">
        {paused ? 'Timer paused' : `${secondsLeft} seconds left`}
      </span>
    </div>
  );
}
