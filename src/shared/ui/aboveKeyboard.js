// Keeps a guess box and its suggestions above a phone's on-screen keyboard.
//
// The keyboard covers the page rather than shrinking it: `dvh` and the layout
// do not change, only `visualViewport` does. The browser scrolls the BOX into
// view and knows nothing of the list under it, so the list opened behind the
// keyboard and players called it slow, or hard to hit (Caden's playtest,
// 2026-12-26).
//
// Combobox imports this on demand, the first time a touch screen focuses one:
// Combobox itself is in the hub's startup bundle, which has a budget.

// The top bar's height (h-14) and a little air: the box never goes under it.
const TOP = 64;
const GAP = 8;

/** How far to scroll so `list` ends above the keyboard, short of pushing the box under the top bar. */
export function scrollNeeded({ boxTop, listBottom, viewTop, viewBottom }) {
  const hidden = listBottom + GAP - viewBottom;
  const room = boxTop - viewTop - TOP;
  return Math.max(0, Math.min(hidden, room));
}

/**
 * Starts following the keyboard for the box in `root`; `listOf()` is its open
 * list, or null. Returns `{ fit, stop }`: `fit` after the list changes, `stop`
 * when the box loses focus. In a dialog, which scrolls itself, both do nothing.
 */
export function followKeyboard(root, listOf) {
  const view = window.visualViewport;
  if (!view || root.closest('[role="dialog"]')) return { fit() {}, stop() {} };
  const { body } = document;
  const fit = () => {
    // The page needs somewhere to scroll TO: a round's box is often its last thing.
    const covered = document.documentElement.clientHeight - view.height;
    body.style.paddingBottom = covered > 0 ? `${Math.round(covered)}px` : '';
    const list = listOf();
    if (!list) return;
    const by = scrollNeeded({
      boxTop: root.getBoundingClientRect().top,
      listBottom: list.getBoundingClientRect().bottom,
      viewTop: view.offsetTop,
      viewBottom: view.offsetTop + view.height,
    });
    if (by > 1) window.scrollBy(0, by);
  };
  fit();
  view.addEventListener('resize', fit);
  return {
    fit,
    stop() {
      view.removeEventListener('resize', fit);
      // A moment later, not at once, or the page would jump between a tap on
      // "Lock in" landing and its click. Another box may have the keyboard by then.
      setTimeout(() => {
        if (!document.activeElement?.matches?.('[role="combobox"]')) body.style.paddingBottom = '';
      }, 300);
    },
  };
}
