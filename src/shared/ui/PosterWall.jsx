import { useMemo, useState } from 'react';
import { usePosters } from '../context/posterContext';
import { hangPosters } from '../utils/posterWall';

// The picture behind a screen: covers from the player's own list (popular shows'
// until they have one), hung in tilted columns. Decoration, so the whole of it is aria-hidden by whoever mounts it.
//
// It fills its positioned parent and does not darken itself: how dark a wall has
// to be depends on what stands on it, so each caller lays its own gradient over.
//
// With nothing to hang, no signal say (`print` is one of ART's), the arcade's own woodblock
// takes its place, multiplied over the brand gradient: black ink on a neon sky.
// The colour is CSS, never in the file. Scaled up a little, so the paper margin at
// the edge of the scan is never in view.
const COLUMNS = 12;
const ROWS = 4;

export default function PosterWall({ seed, print, className = '' }) {
  const { pool, draw, pending } = usePosters();
  const posters = useMemo(() => hangPosters(pool, `${draw}|${seed}`), [pool, draw, seed]);
  // A dead link (an old import, no signal) leaves a gap in the wall rather than
  // a broken-image box; when all of them fail the print takes over.
  const [broken, setBroken] = useState(() => new Set());
  const hung = posters.filter((src) => !broken.has(src));

  if (!hung.length && !pending) {
    return (
      <div className={`absolute inset-0 isolate bg-primary ${className}`} data-wall="print">
        <img
          src={print.src}
          alt=""
          decoding="async"
          className="absolute inset-0 h-full w-full scale-110 object-cover object-[40%_50%] mix-blend-multiply
            sm:object-[70%_50%]"
        />
      </div>
    );
  }
  return (
    <div className={`absolute inset-0 overflow-hidden ${className}`} data-wall="posters">
      {/* What shows while the covers are on their way, so a cold start is lit
          rather than black. */}
      <div className="glow absolute inset-0" />
      {/* A fixed count of fixed-width columns, centred and clipped, rather than
          a grid that fits the screen: a phone shows the middle of the same wall,
          so nothing has to measure anything. -top hides the gap the tilt opens. */}
      <div
        className="absolute -top-24 left-1/2 grid -translate-x-1/2 -rotate-6 gap-3 sm:gap-4
          grid-cols-[repeat(12,7rem)] sm:grid-cols-[repeat(12,10.5rem)]"
      >
        {hung.length > 0 && Array.from({ length: COLUMNS * ROWS }, (_, i) => {
          const src = hung[(i % COLUMNS + Math.floor(i / COLUMNS) * 5) % hung.length];
          return (
            <img
              key={i}
              src={src}
              alt=""
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setBroken((was) => new Set(was).add(src))}
              className={`relative aspect-[2/3] w-full rounded-pop-sm object-cover ${i % 2 ? 'translate-y-10' : ''}`}
            />
          );
        })}
      </div>
    </div>
  );
}
