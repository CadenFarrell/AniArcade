import { CARD_HEIGHT } from './tierDrop';

// The height of the unplaced strip's card area, in pixels.

/** One row of cards and its padding, the least that still shows a whole card. */
export const STRIP_MIN = CARD_HEIGHT + 16;
/** Tall enough for two rows, where a phone's strip wraps and stops sliding sideways. */
export const STRIP_WRAPS = STRIP_MIN + CARD_HEIGHT / 2;
/** Where it starts. A computer sees the top of a second row, which says it scrolls. */
export const STRIP_PEEK = { phone: STRIP_MIN, wide: 190 };

// The top bar, the strip's own header, and enough board to drop a card on.
const KEEP_CLEAR = 330;

export const clampStrip = (height, windowHeight) => Math.round(
  Math.max(STRIP_MIN, Math.min(height, windowHeight - KEEP_CLEAR))
);
