import { useEffect } from 'react';

// Keeps a guess box and its suggestions above a phone's on-screen keyboard.
//
// The keyboard covers the page rather than shrinking it: `dvh` and the layout
// do not change, only `visualViewport` does. The browser scrolls the BOX into
// view and knows nothing of the list under it, so the list opened behind the
// keyboard and players called it slow, or hard to hit (Caden's playtest,
// 2026-12-26).

export const isTouch = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);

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
 * `focused`: the box has the keyboard. `count`: how many suggestions show, 0
 * for none. Does nothing with a mouse, or in a dialog, which scrolls itself.
 */
export function useAboveKeyboard(rootRef, listRef, { focused, count }) {
  // The page needs somewhere to scroll TO: a round's box is often its last
  // thing. Taken back a moment after the box loses focus, not at once, or the
  // page would jump between a tap on "Lock in" landing and its click.
  useEffect(() => {
    const view = window.visualViewport;
    if (!focused || !view || !isTouch() || rootRef.current?.closest('[role="dialog"]')) return undefined;
    const body = document.body;
    const pad = () => {
      const covered = document.documentElement.clientHeight - view.height;
      body.style.paddingBottom = covered > 0 ? `${Math.round(covered)}px` : '';
    };
    pad();
    view.addEventListener('resize', pad);
    return () => {
      view.removeEventListener('resize', pad);
      setTimeout(() => {
        // Another box may have taken the keyboard in the meantime.
        if (!document.activeElement?.matches?.('[role="combobox"]')) body.style.paddingBottom = '';
      }, 300);
    };
  }, [focused, rootRef]);

  useEffect(() => {
    const view = window.visualViewport;
    if (!focused || !count || !view || !isTouch() || rootRef.current?.closest('[role="dialog"]')) return undefined;
    const fit = () => {
      const box = rootRef.current?.getBoundingClientRect();
      const list = listRef.current?.getBoundingClientRect();
      if (!box || !list) return;
      const by = scrollNeeded({
        boxTop: box.top, listBottom: list.bottom, viewTop: view.offsetTop, viewBottom: view.offsetTop + view.height,
      });
      if (by > 1) window.scrollBy(0, by);
    };
    fit();
    view.addEventListener('resize', fit);
    return () => view.removeEventListener('resize', fit);
  }, [focused, count, rootRef, listRef]);
}
