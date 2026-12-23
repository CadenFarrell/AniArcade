import { memo, useRef } from 'react';
import { PAPER, VIEW, inkOf, outlineFor, toView } from '../sketch';

// One stroke, redrawn only when its points change. The brush outline is real
// work (perfect-freehand walks every point), and every 250ms chunk hands the
// canvas a fresh strokes array — online, parseStrokes rebuilds every stroke
// from the snapshot — so without this a 300-stroke drawing would recompute
// all 300 outlines four times a second. Compared by value, never identity:
// ink, size, point count and both ends. The ends matter because Undo frees a
// stroke's index for the next one, which could land on the same count.
const samePts = (a, b) => a.length === b.length
  && a[0] === b[0] && a[1] === b[1] && a.at(-2) === b.at(-2) && a.at(-1) === b.at(-1);
const StrokePath = memo(
  function StrokePath({ c, w, pts }) {
    return <path d={outlineFor(pts, c, w)} fill={inkOf(c)} />;
  },
  (prev, next) => prev.c === next.c && prev.w === next.w && samePts(prev.pts, next.pts),
);

// The live pad's width, capped so the controls stay on screen. At full width
// on a 412x915 phone the Draw! screen ran ~1,000px and the drawer scrolled
// mid-turn to tap "<name> got it" (playtest 2026-12-07). The pad takes the
// viewport's height less --pad-chrome, kept 4:3 by narrowing, so the stroke
// space (VIEW) never changes — a narrower pad only draws the same numbers
// smaller. Measured 2026-12-10 on the browser bots' screens:
// - phone, stacked (PadLayout): ~380px above the pad (top bar, scores, header
//   and clock), ~245px below it to the end of the first row of names (toolbar,
//   Peek / Give up, "Who named it?"), plus slack: 40rem. Nearly full width on
//   a 412x915 phone, the floor on the Pixel 7's 839.
// - md and up, controls beside the pad: only the ~410px above it plus the
//   page's foot: 27rem, ~490px wide on a 1280x800 laptop. The same 40rem there
//   left a 260px pad in a 670px column.
// FLOOR_PX keeps a landscape phone from a sliver of a pad; that view scrolls.
// The two values are static class strings, so Tailwind sees them.
const FLOOR_PX = 260;
const FIT_CHROME = '[--pad-chrome:40rem] md:[--pad-chrome:27rem]';
const FIT_WIDTH = `min(100%, max(${FLOOR_PX}px, calc((100dvh - var(--pad-chrome)) * 4 / 3)))`;

/**
 * The drawing, as SVG rather than `<canvas>`: every stroke is a `<path>` in
 * one 4:3 coordinate space (sketch.js's VIEW), so it scales to any screen from
 * the same numbers, and jsdom — which has no canvas — can draw on it and read
 * it back, so the component tests and the playtest bots play real turns.
 *
 * With `onBegin` it is the drawer's pad: pointer events, captured so a line
 * leaving the box keeps drawing, and `touch-action: none` so a finger draws
 * instead of scrolling the page. Without, it is the guessers' view of the same
 * picture. `ink` and `size` are the pen the toolbar holds.
 *
 * Drawing is pointer-only by nature; the picture is described by its label
 * ("Drawing, 12 strokes"), and every other control on the screen is a button.
 *
 * `fit` caps the pad to the viewport's height (FIT_WIDTH), for the live turn
 * views; the reveal's copy leaves it off and stays full width.
 */
export default function SketchCanvas({
  strokes, ink = 0, size = 1, onBegin, onExtend, onEnd, label = 'Drawing', fit = false, className = '',
}) {
  const box = useRef(null);
  const down = useRef(false);
  const drawing = Boolean(onBegin);
  const at = (e) => toView(e.clientX, e.clientY, box.current.getBoundingClientRect());

  const handlers = drawing ? {
    onPointerDown: (e) => {
      if (e.button != null && e.button > 0) return;
      e.preventDefault();
      down.current = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      onBegin(ink, size, at(e));
    },
    onPointerMove: (e) => {
      if (!down.current) return;
      // A fast pen arrives as several samples per frame; each is a point.
      const samples = e.nativeEvent?.getCoalescedEvents?.() ?? [];
      for (const s of samples.length ? samples : [e]) onExtend(at(s));
    },
    onPointerUp: () => { if (down.current) { down.current = false; onEnd(); } },
    onPointerCancel: () => { if (down.current) { down.current = false; onEnd(); } },
  } : {};

  return (
    <div
      className={`overflow-hidden rounded-pop border border-ink bg-paper shadow-pop-sm ${fit ? `mx-auto ${FIT_CHROME}` : ''} ${className}`}
      style={fit ? { width: FIT_WIDTH } : undefined}
    >
      <svg
        ref={box}
        viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}
        role="img"
        aria-label={`${label}, ${strokes.length} stroke${strokes.length === 1 ? '' : 's'}`}
        data-sketch={drawing ? 'pad' : 'view'}
        className={`block aspect-[4/3] w-full ${drawing ? 'cursor-crosshair touch-none select-none' : ''}`}
        {...handlers}
      >
        <rect width={VIEW.w} height={VIEW.h} fill={PAPER} />
        {strokes.map((s) => <StrokePath key={s.i} c={s.c} w={s.w} pts={s.pts} />)}
      </svg>
    </div>
  );
}
