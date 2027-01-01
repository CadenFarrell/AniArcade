import { lazy } from 'react';

// A game's top component, loaded on demand rather than bundled into the hub.
//
// Every game used to be imported eagerly by hub/registry.js, so the menu could
// not paint until all seven games — and Firebase, dnd-kit and every screen they
// own — had downloaded and parsed: one ~1 MB file before the first tile. A
// game's descriptor still carries its title, blurb, kana and accent eagerly,
// because that is the menu; only `Component` defers.
//
// `preload()` is the other half. HubScreen calls it for every game once the
// menu is up and the browser is idle, so by the time a tile is tapped its code
// is almost always already here and the tap is instant — the menu got faster
// without opening a game getting slower. It is memoized, so the background
// preload and a tap racing it share one request rather than fetching twice.
//
// A failed load is FORGOTTEN rather than memoized, so leaving to the hub and
// tapping again really retries. And it is tagged `gameLoad`, so ErrorBoundary
// can tell "the code never arrived" from "the game crashed": the first is a
// connection problem or a tab left open across a deploy (the old chunk's hashed
// filename no longer exists), and its fix is a plain reload — never the Reset
// button a crash offers, which would throw away saved rooms for nothing.
//
// Code that is already here renders AT ONCE. React's `lazy` waits on a promise even when it has
// long since resolved, which shows the fallback, and once a fallback is up React keeps it for
// 300ms: every preloaded game opened on a flash of its loading screen (seen 2026-12-31, when the
// pink slab that had hidden it went). A `then` that answers on the spot never suspends.
export function lazyGame(load) {
  let pending = null;
  let loaded = null;
  const preload = () => {
    pending ??= load().then((m) => { loaded = m; return m; }).catch((cause) => {
      pending = null;
      throw Object.assign(new Error(`Could not load the game: ${cause?.message ?? cause}`), {
        gameLoad: true,
        cause,
      });
    });
    return pending;
  };
  const Component = lazy(() => (loaded ? { then: (done) => done(loaded) } : preload()));
  Component.preload = preload;
  return Component;
}

/**
 * Starts downloading every game once the browser has nothing better to do, ONE PER
 * IDLE MOMENT, in menu order. All at once, seventeen games' code arrived together
 * and ran back to back, just as somebody was reaching for their first tile. A tap
 * never waits its turn: it calls the game's own preload.
 *
 * Skipped under Data Saver: someone who asked their phone to save data should
 * not pay for six games they did not open. They get the on-tap load instead,
 * which the loading screen covers.
 *
 * `also` is any other on-demand view's `preload` (the hub's record page), fetched
 * in the same idle pass and under the same Data Saver rule.
 *
 * Returns a cancel function, for the effect that schedules it.
 */
export function preloadGames(games, { idle = globalThis.requestIdleCallback, also = [] } = {}) {
  if (globalThis.navigator?.connection?.saveData) return () => {};
  const jobs = [
    ...games.map((game) => () => {
      // A failed preload is not an error anyone needs to see: the tap retries,
      // and the loading screen says so if it fails again.
      if (game.available) game.Component?.preload?.()?.catch(() => {});
      // The rules sheet too, so "How to play" opens with no wait, and offline
      // it is in the cache with the game (the service worker keeps /assets/).
      game.howTo?.()?.catch(() => {});
    }),
    ...also.map((preload) => () => { preload?.()?.catch(() => {}); }),
  ];
  let stopped = false;
  const next = (wait) => {
    const run = () => {
      if (stopped || !jobs.length) return;
      jobs.shift()();
      next(150);
    };
    if (typeof idle === 'function') idle(run, { timeout: 3000 });
    // Safari has no requestIdleCallback; a short delay still lets the menu paint
    // before the downloads compete with it, and spaces them out.
    else setTimeout(run, wait);
  };
  next(1000);
  return () => { stopped = true; };
}
