import { useEffect, useRef, useState } from 'react';

// "Surprise me" on the board: which tile the light is on, and the way to start and stop it. The
// pick and the clock are surpriseRun.js, loaded on demand.
//
// `paused` is anything that covers or replaces the board. It calls a pick off for good: a game
// must not open from under a dialog the player went to instead.
export function useSurprise({ games, paused, onLand, onPick }) {
  const [lit, setLit] = useState(null);
  // The run under way: its timers, or an empty list while its code loads. A run that was called
  // off in the meantime is no longer this one.
  const run = useRef(null);

  const stop = () => {
    run.current?.forEach(clearTimeout);
    run.current = null;
    setLit(null);
  };
  useEffect(() => (paused ? undefined : stop), [paused]);

  const start = (players) => {
    if (run.current) return;
    const mine = [];
    run.current = mine;
    import('./surpriseRun').then(({ runSurprise }) => {
      if (run.current === mine) run.current = runSurprise({ games, players, setLit, onLand, onPick });
      // Nothing to wait for: the game opened at once, or none fits.
      if (!run.current?.length) run.current = null;
    }).catch(() => { run.current = null; });
  };

  return { lit, start, stop };
}
