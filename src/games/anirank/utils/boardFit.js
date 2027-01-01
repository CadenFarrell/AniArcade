import { CARD_HEIGHT } from './tierDrop';

// The sizes that let the whole tier board and some unplaced cards share the
// screen (Caden, 2026-12-27). Pure numbers; hooks/useBoardFit.js feeds them.

/** From here up the unplaced cards stand beside the board, not under it. */
export const SIDE_FROM = 1024;

export const CARD_GAP = 6;
/** The smallest card whose name still reads. Past it the board scrolls. */
export const CARD_MIN = 64;
export const cardWidth = (height) => Math.round((height * 96) / CARD_HEIGHT);

/**
 * The biggest card height at which every row fits in `room` pixels.
 *
 * `counts` is each row's number of cards and `width` a row's inside, so a row
 * that needs a second line is paid for. `spare` is lines of cards that share
 * the room without being rows: a phone's strip shows one.
 */
export function fitCard({ room, width, counts, spare = 0 }) {
  for (let height = CARD_HEIGHT; height > CARD_MIN; height--) {
    const across = Math.max(1, Math.floor((width + CARD_GAP) / (cardWidth(height) + CARD_GAP)));
    const used = counts.reduce((sum, n) => {
      const lines = Math.max(1, Math.ceil(n / across));
      return sum + lines * (height + CARD_GAP) - CARD_GAP;
    }, spare * height);
    if (used <= room) return height;
  }
  return CARD_MIN;
}

/** The strip's own size: a height under the board, a width beside it. */
export const STRIP = {
  height: { min: CARD_MIN + 16, step: 40 },
  // Three full-size cards across to start with, beside a Windows scrollbar (17px)
  // and the panel's own handle and padding (41px). Without the scrollbar counted
  // the third card dropped to the next line.
  width: { min: 200, step: 40, start: 364 },
};
/** Tall enough for two rows, where a phone's strip wraps and stops sliding sideways. */
export const STRIP_WRAPS = 180;

// What the board keeps: some of it above the strip, or rows wide enough to use.
const KEEP = { height: 330, width: 600 };

export const clampStrip = (axis, size, windowSize) => Math.round(
  Math.max(STRIP[axis].min, Math.min(size, windowSize - KEEP[axis]))
);

// How much larger than usual the page is drawn: 1 on a phone or a laptop, more on an
// upright tablet or a big monitor (the root font size in index.css). jsdom has none.
export function pageScale() {
  return (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
}
