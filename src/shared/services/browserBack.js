// The only file that touches the browser's history for going back. What back DOES is
// hooks/useBrowserBack.js; this is how the press is caught. Loaded on demand by HubScreen.
//
// There is no router, so the browser sees one page and back leaves it. While anything on screen
// has a way back, a few SPARE entries sit above the real page, all at the same address. A back
// press uses one up, which arrives here as `popstate`, and the top handler runs.
//
// WHY SEVERAL, AND WHY THEY ARE TOPPED UP ONLY ON A TAP OR A KEY. Chrome skips an entry that
// added others without the player touching the page since they landed on it (its guard against
// sites that trap people). With one spare put back after every press, a second back in a row
// (open "Leave the game?", then go to the hub) would skip the lot and leave the site mid-game. So
// presses in a row use up spares that were added after a real touch, and the next touch refills
// them. More than SPARES in a row can still leave, and that is the browser's call to make.
//
// Each spare is numbered in `history.state`, never in a variable alone: a refresh keeps the
// entries, and the page that comes back has to know how many are under it.
//
// With nothing left to go back to they are taken away again, or the menu would need several
// presses to leave.
import { backStack } from '../hooks/useBrowserBack';

export const SPARES = 4;
// One screen replacing another empties the list for a moment, and that is not "nothing to go
// back to".
const SETTLE_MS = 60;
const KEY = 'aniBack';

const topBack = () => backStack.reduce((top, e) => (top && top.level > e.level ? top : e), null);
const depth = () => window.history.state?.[KEY] ?? 0;

export function startBrowserBack() {
  let at = depth();
  let touched = navigator.userActivation?.hasBeenActive ?? false;
  let removing = false; // our own history.go is on its way, and its popstate is not a press
  let timer = null;

  const fill = () => {
    for (let n = depth() + 1; n <= SPARES; n += 1) {
      window.history.pushState({ ...window.history.state, [KEY]: n }, '');
    }
    at = depth();
  };

  const settle = () => {
    if (removing) return;
    if (!backStack.length) {
      if (!depth()) return;
      removing = true;
      window.history.go(-depth());
    } else if (touched) fill();
  };
  const settleSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(settle, SETTLE_MS);
  };

  const onPop = () => {
    const back = depth() < at;
    at = depth();
    if (removing) {
      removing = false;
      settleSoon();
      return;
    }
    // Forward onto a spare is nobody going anywhere.
    if (back) {
      touched = false;
      // Mid change of scene a press is ignored, as a tap is (hub/useWipe.js).
      if (!document.querySelector('[data-wipe]')) topBack()?.run();
      // The last spare is gone. Chrome will not count one added now, but other browsers do.
      if (!at && backStack.length) fill();
    }
    settleSoon();
  };

  const onTouch = (e) => {
    if (e.key === 'Escape') return; // not a touch in the browser's eyes
    touched = true;
    if (backStack.length && !removing) fill();
  };

  // Closing a dialog on the menu takes the spares away, which would scroll the page to wherever
  // it was when they were added.
  window.history.scrollRestoration = 'manual';
  backStack.changed = settleSoon;
  window.addEventListener('popstate', onPop);
  window.addEventListener('pointerup', onTouch, true);
  window.addEventListener('keydown', onTouch, true);
  settleSoon();

  return () => {
    clearTimeout(timer);
    if (backStack.changed === settleSoon) backStack.changed = null;
    window.removeEventListener('popstate', onPop);
    window.removeEventListener('pointerup', onTouch, true);
    window.removeEventListener('keydown', onTouch, true);
  };
}
