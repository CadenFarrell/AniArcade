import { useEffect, useRef, useState } from 'react';
import { storage } from '../../../shared/services/storage';
import { SIDE_FROM, STRIP, clampStrip, pageScale } from '../utils/boardFit';

// Where the unplaced strip is and how big, dragged by the edge that faces the
// board (Caden, 2026-12-27). Beside the board on a computer, under it on a
// phone, and each remembers its own size on this device. Not in PRESERVED_KEYS,
// since losing one costs a drag.
const KEYS = { height: 'anirank_strip_height', width: 'anirank_strip_width' };

const readWindow = () => ({ width: window.innerWidth, height: window.innerHeight });
const read = (axis) => {
  const saved = storage.getItem(KEYS[axis]);
  return Number.isFinite(saved) ? saved : null;
};

/**
 * `{ side, size, min, max, handlers }`: the handlers go on the handle. `size`
 * is null for a strip under the board nobody has resized, which is then as tall
 * as one row of whatever size the cards are (TierBoard.css).
 */
export function useStripSize(panel) {
  // What is saved is what was asked for: a window made small for a minute
  // squeezes the strip, and gives it back when it grows.
  const [wanted, setWanted] = useState(() => ({ height: read('height'), width: read('width') }));
  const [win, setWin] = useState(readWindow);
  useEffect(() => {
    const measure = () => setWin(readWindow());
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const side = win.width >= SIDE_FROM;
  const axis = side ? 'width' : 'height';
  const clamp = (n) => clampStrip(axis, n, win[axis]);
  // Worked out on each render, so a window moved to a bigger screen gets that screen's.
  const start = side ? STRIP.width.start * pageScale() : null;
  const asked = wanted[axis] ?? start;
  const size = asked == null ? null : clamp(asked);
  // The strip under the board is sized by its cards, without its own heading.
  const now = () => size ?? panel.current?.querySelector('[data-strip-cards]')?.offsetHeight ?? STRIP.height.min;

  const set = (n, keep) => {
    setWanted((w) => ({ ...w, [axis]: n }));
    if (keep) storage.setItem(KEYS[axis], n);
  };
  const from = useRef(null); // { at, size, was } where a drag began
  const along = (e) => (side ? e.clientX : e.clientY);
  // Towards the board is bigger, whichever edge this is.
  const at = (e) => clamp(from.current.size + from.current.at - along(e));

  const handlers = {
    onPointerDown: (e) => {
      if (e.button) return;
      e.preventDefault(); // or the drag selects the page's text
      e.currentTarget.focus();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      from.current = { at: along(e), size: now(), was: wanted[axis] };
    },
    onPointerMove: (e) => { if (from.current) set(at(e)); },
    onPointerUp: (e) => {
      if (!from.current) return;
      // A plain press resizes nothing.
      if (along(e) !== from.current.at) set(at(e), true);
      from.current = null;
    },
    onPointerCancel: () => {
      if (from.current) set(from.current.was);
      from.current = null;
    },
    onKeyDown: (e) => {
      const by = { ArrowUp: 1, ArrowLeft: 1, ArrowDown: -1, ArrowRight: -1 }[e.key];
      if (!by) return;
      e.preventDefault(); // or the page scrolls as well
      set(clamp(now() + by * STRIP[axis].step), true);
    },
  };
  return { side, size, min: STRIP[axis].min, max: clamp(Infinity), handlers };
}
