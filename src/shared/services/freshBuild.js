// Is the site on a newer build than this page? (hub/useFreshBuild.js acts on the answer.)
//
// A page keeps the code it loaded with until it is reloaded, so a tab left open ran an old
// build for days: a friend's phone and yours could be playing different rules in one room, and
// with no service worker its next game's chunk was gone from the server.
//
// /version.json is written beside every build by sw/plugin.js and holds the commit it was made
// from, the same id this code carries. "Different", never "newer": a rollback is a new build too.
// Same origin, never stored by the worker (precache.js), served no-cache (firebase.json).
const BUILD = import.meta.env.VITE_APP_BUILD;
export const RETRY_MS = 30 * 60_000;
export const TRIED_KEY = 'aniarcade_build_tried';

// The dev server has no version.json, and a build made without git has no id to compare.
export const canCheckBuild = Boolean(import.meta.env.PROD && BUILD && BUILD !== 'dev');

/** The id of the build the site is on when it is not this one, else null. Any failure is null. */
export async function differentBuild(mine = BUILD) {
  try {
    const res = await fetch('/version.json', { cache: 'no-store' });
    // Hosting answers a missing file with index.html and a 200, which fails to parse: null.
    const { build } = res.ok ? await res.json() : {};
    return typeof build === 'string' && build && build !== mine ? build : null;
  } catch {
    return null;
  }
}

/**
 * Whether to reload for `build` now, noting the try. A reload can land on the old page again (the
 * worker gives a slow connection its stored copy), and that page would find the same new build:
 * so one try per build every half hour, and none at all where the note cannot be kept.
 */
export function claimReload(build, now = Date.now()) {
  try {
    const [tried, at] = (sessionStorage.getItem(TRIED_KEY) ?? '').split(' ');
    if (tried === build && now - Number(at) < RETRY_MS) return false;
    const note = `${build} ${now}`;
    sessionStorage.setItem(TRIED_KEY, note);
    return sessionStorage.getItem(TRIED_KEY) === note;
  } catch {
    return false;
  }
}
