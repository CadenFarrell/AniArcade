import { useCallback, useEffect, useRef, useState } from 'react';
import { useProfileStore } from '../context/profileContext';
import { addRefreshFindings } from '../utils/refreshNotice';

/**
 * Refreshes every saved profile's list in the background (utils/listRefresh.js
 * says why and which). One call, in HubScreen, which stays mounted under every
 * game. A check runs on mount, when the tab comes back into view, when the
 * device comes back online, and when `paused` turns off; each pass runs only
 * the profiles six hours past their last try, so a quick tab switch costs one
 * look at a stamp.
 *
 * `paused` is "a game is open": nothing STARTS under a game, since a phone
 * mid-round should spend its connection on the round, and a game's seated
 * copies of a profile would not see the new shows until the next game anyway.
 * A refresh already running finishes, and the next profile waits for the hub.
 *
 * The pass itself (services/listRefreshPass.js) is imported on demand, after
 * the hub has painted, to keep it out of the startup budget.
 *
 * Returns `{ findings, dismiss }`: what the refreshes added, per profile, for
 * the hub's notice (refreshNotice). Failures say nothing — the manual Refresh
 * is where an error is worth reading.
 */
export function useAutoRefreshList({ paused = false } = {}) {
  const { profiles, activeId, getProfile, saveProfile } = useProfileStore();
  const [findings, setFindings] = useState([]);
  // The running pass's controller, and the "already running" flag: a focus
  // during a pass does not start a second. Cleared by the unmount cleanup as
  // well as by the pass itself, so StrictMode's remount starts afresh rather
  // than finding the aborted pass still "running".
  const controllerRef = useRef(null);
  // The latest render's values for the pass, which outlives the render that
  // started it.
  const latestRef = useRef({ profiles, activeId, paused });
  useEffect(() => {
    latestRef.current = { profiles, activeId, paused };
  });

  const run = useCallback(async () => {
    if (controllerRef.current || latestRef.current.paused) return;
    if (document.visibilityState === 'hidden') return;
    // Offline there is nothing to ask, and a failed try would be stamped six
    // hours out. The 'online' listener below picks it up instead.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const controller = new AbortController();
    controllerRef.current = controller;
    let found = [];
    try {
      const { runRefreshPass } = await import('../services/listRefreshPass');
      found = await runRefreshPass({
        latest: () => latestRef.current,
        getProfile,
        saveProfile,
        signal: controller.signal,
      });
    } catch {
      // The chunk did not arrive (offline, or a tab left open across a
      // deploy). Nothing was stamped, so the next check tries again.
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
    if (found.length > 0) setFindings((prev) => addRefreshFindings(prev, found));
  }, [getProfile, saveProfile]);

  // On mount, and each time the hub comes back from a game.
  useEffect(() => {
    if (!paused) run();
  }, [paused, run]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') run();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', run);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', run);
    };
  }, [run]);

  // Leaving stops the fetch rather than spending AniList's allowance on a list
  // nobody is waiting for.
  useEffect(() => () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
  }, []);

  const dismiss = useCallback(() => setFindings([]), []);
  return { findings, dismiss };
}
