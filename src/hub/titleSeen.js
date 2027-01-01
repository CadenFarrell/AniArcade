// When this tab's player last touched the arcade, which decides whether the start
// screen greets them: 30 minutes (Caden, 2026-12-31). Before that it showed once per tab,
// so a tab left open for days came back straight to the menu.
//
// A time rather than a flag, so a quick refresh still lands on the hub: a player who
// reloads in the middle of a game night should rejoin their room from there, not press
// start again. sessionStorage, so a new tab is always a fresh arrival.
//
// Every access is guarded. Private modes and locked-down browsers can throw on
// sessionStorage, and the failure mode chosen is "show the start screen again", which
// costs one tap, rather than a crash before the arcade has painted.
export const TITLE_KEY = 'aniarcade_title_seen';
export const AWAY_MS = 30 * 60_000;

export function readTitleSeen(now = Date.now()) {
  try {
    const last = Number(sessionStorage.getItem(TITLE_KEY));
    // Tabs from before this was a time hold '1', which reads as long ago.
    return last > 0 && now - last < AWAY_MS;
  } catch {
    return false;
  }
}

export function markTitleSeen(at = Date.now()) {
  try {
    sessionStorage.setItem(TITLE_KEY, String(at));
  } catch {
    // Nothing to do: the start screen will simply show again next load.
  }
}
