import { useEffect, useRef, useState } from 'react';
import { moveCutoff } from '../tiers';
import { useEdgeScroll } from './useTierDrag';

// Dragging the line where a tier ends, in Ranking (Caden, 2026-12-27: shows
// added near the top all went into S, and nothing on screen said S was growing).
//
// Not dnd-kit: a line is not a card and must not be dropped among them. It
// listens on the window, because the line's own element moves in the page as it
// passes cards, and a moved element loses the pointer it had captured.

/** Returns the list with the line where it is being held, and `grab(event, rowIndex)`. */
export function useCutoffDrag({ list, board, onDrop }) {
  const [drag, setDrag] = useState(null); // { row, end }
  const pointer = useRef(null);
  const shown = drag ? moveCutoff(list, drag.row, drag.end) : list;

  // The listeners live as long as the drag, and need the newest of these.
  const latest = useRef(null);
  useEffect(() => { latest.current = { list, onDrop }; });

  const row = drag?.row ?? null;
  useEffect(() => {
    if (row == null) return undefined;
    // The line goes under every card whose middle is above the pointer.
    const endNow = () => {
      const cards = [...(board.current?.querySelectorAll('[data-lane] [data-card]') ?? [])];
      return cards.filter((c) => {
        const box = c.getBoundingClientRect();
        return (box.top + box.bottom) / 2 < pointer.current.y;
      }).length;
    };
    const follow = () => {
      const end = endNow();
      setDrag((d) => (!d || d.end === end ? d : { ...d, end }));
    };
    let moved = false;
    const move = (e) => { moved = true; pointer.current = { x: e.clientX, y: e.clientY }; follow(); };
    // Asked again at the release, not taken from the last render, which a quick
    // flick beats (useTierDrag.js). A plain press moves nothing.
    const drop = () => {
      if (moved) latest.current.onDrop(moveCutoff(latest.current.list, row, endNow()));
      setDrag(null);
    };
    const cancel = () => setDrag(null);
    const escape = (e) => { if (e.key === 'Escape') cancel(); };
    const events = [['pointermove', move], ['pointerup', drop], ['pointercancel', cancel], ['keydown', escape], ['scroll', follow]];
    for (const [name, on] of events) window.addEventListener(name, on);
    return () => { for (const [name, on] of events) window.removeEventListener(name, on); };
  }, [row, board]);

  useEdgeScroll(row != null, pointer);

  const grab = (event, rowIndex, end) => {
    if (event.button) return;
    event.preventDefault(); // or the drag selects the page's text
    event.currentTarget.focus();
    pointer.current = { x: event.clientX, y: event.clientY };
    setDrag({ row: rowIndex, end });
  };

  return { shown, grab, grabbed: row };
}
