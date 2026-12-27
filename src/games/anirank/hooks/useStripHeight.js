import { useEffect, useRef, useState } from 'react';
import { storage } from '../../../shared/services/storage';
import { STRIP_PEEK, clampStrip } from '../utils/stripHeight';

// How tall the unplaced strip is, dragged by its top edge (Caden, 2026-12-27).
// The device's own, like the music volume: a laptop and a phone want different
// ones. Not in PRESERVED_KEYS, since losing it costs one drag.
const KEY = 'anirank_strip_height';

const narrow = () => window.innerWidth < 640;

/** `{ height, room, onPointerDown…, onKeyDown }`; the handlers go on the handle. */
export function useStripHeight() {
  const [wanted, setWanted] = useState(() => {
    const saved = storage.getItem(KEY);
    return Number.isFinite(saved) ? saved : STRIP_PEEK[narrow() ? 'phone' : 'wide'];
  });
  // What is saved is what was asked for: a window made small for a minute
  // squeezes the strip, and gives it back when it grows.
  const [windowHeight, setWindowHeight] = useState(() => window.innerHeight);
  useEffect(() => {
    const measure = () => setWindowHeight(window.innerHeight);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const height = clampStrip(wanted, windowHeight);
  const from = useRef(null); // { y, height } where a drag began

  const at = (e) => clampStrip(from.current.height + from.current.y - e.clientY, windowHeight);
  const handlers = {
    onPointerDown: (e) => {
      if (e.button) return;
      e.preventDefault(); // or the drag selects the page's text
      e.currentTarget.focus();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      from.current = { y: e.clientY, height };
    },
    onPointerMove: (e) => { if (from.current) setWanted(at(e)); },
    onPointerUp: (e) => {
      if (!from.current) return;
      const next = at(e);
      from.current = null;
      setWanted(next);
      storage.setItem(KEY, next);
    },
    onPointerCancel: () => {
      if (from.current) setWanted(from.current.height);
      from.current = null;
    },
    onKeyDown: (e) => {
      const by = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (!by) return;
      e.preventDefault(); // or the page scrolls as well
      const next = clampStrip(height + by * 40, windowHeight);
      setWanted(next);
      storage.setItem(KEY, next);
    },
  };
  return { height, max: clampStrip(Infinity, windowHeight), handlers };
}
