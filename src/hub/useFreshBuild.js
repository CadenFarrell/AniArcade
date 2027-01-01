import { useEffect, useRef, useState } from 'react';
import { canCheckBuild, claimReload, differentBuild } from '../shared/services/freshBuild';

const EVERY_MS = 30 * 60_000;
// Coming and going between tabs asks once a minute at most.
const GAP_MS = 60_000;
// Left after a game or a dialog closes before the page goes, so "left the room" and a signed-in
// player's save are on their way first.
export const SETTLE_MS = 1500;

// Moves an open page to the newest build by itself (Caden, 2026-12-31: no "update" button, which
// people can ignore). `ready` is "on the start screen or the plain menu": nothing ever reloads
// under a game, a dialog or an open list. What is found there waits for the menu.
//
// It asks when the tab comes back, on each return to the menu, and every half hour in view.
export function useFreshBuild({ ready, enabled = canCheckBuild, reload = () => window.location.reload() }) {
  const [found, setFound] = useState(null);
  // From the moment the page opened, which is as fresh as it gets.
  const askedAt = useRef(null);
  const readyAt = useRef(0);
  const reloadRef = useRef(reload);
  useEffect(() => { reloadRef.current = reload; });

  useEffect(() => {
    if (!enabled) return undefined;
    askedAt.current ??= Date.now();
    const ask = async () => {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - askedAt.current < GAP_MS) return;
      askedAt.current = Date.now();
      setFound(await differentBuild());
    };
    if (ready) ask();
    document.addEventListener('visibilitychange', ask);
    const timer = setInterval(ask, EVERY_MS);
    return () => {
      document.removeEventListener('visibilitychange', ask);
      clearInterval(timer);
    };
  }, [enabled, ready]);

  useEffect(() => { if (ready) readyAt.current = Date.now(); }, [ready]);
  useEffect(() => {
    if (!found || !ready) return undefined;
    const wait = Math.max(0, readyAt.current + SETTLE_MS - Date.now());
    const timer = setTimeout(() => {
      if (claimReload(found)) reloadRef.current();
      else setFound(null); // Tried already: the next ask looks again.
    }, wait);
    return () => clearTimeout(timer);
  }, [found, ready]);
}
