// Where a dragged card would land on the tier board, worked out from the
// pointer. Pure numbers, so it is tested without a browser; hooks/useTierDrag.js
// feeds it the live boxes.

// A card's height in the Tiers view and the strip, and so an empty row's: they
// have to match, or a row grows as a card is dragged into it. A style and not a
// class because every new class is paid for in the hub's startup stylesheet.
export const CARD_HEIGHT = 104;

// Droppable zones are namespaced because card ids are folded titles: a show
// called "Tray" would otherwise produce the id the tray is listening on.
const ZONE = 'zone:';
export const TRAY = 'tray';
export const zoneId = (rowId) => `${ZONE}${rowId}`;

// How far above the first row still counts as aiming at it. Further up is the
// header, where letting go means "never mind".
const ABOVE = 30;

const within = (p, r) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
const gap = (v, from, to) => Math.max(from - v, 0, v - to);

const nearest = (items, distance) => {
  let best = null;
  let least = Infinity;
  for (const item of items) {
    const d = distance(item.rect);
    if (d < least) { least = d; best = item; }
  }
  return best;
};

/**
 * The row under the pointer → its id, TRAY, or null for nowhere.
 *
 * The strip is asked first: it is pinned OVER the board, so whatever row is
 * behind it is under the pointer too, and the player cannot see that one.
 * Below the last row still means the last row, because a short ranking leaves
 * empty page there and "under everything" is where last place is.
 */
export function rowAt(point, tray, rows) {
  if (tray && within(point, tray)) return TRAY;
  if (!rows.length || point.y < Math.min(...rows.map((r) => r.rect.top)) - ABOVE) return null;
  return nearest(rows, (r) => gap(point.y, r.top, r.bottom)).id;
}

/**
 * The card nearest the pointer in one row → its id, or null in an empty row.
 *
 * By LINE first, then along it. Plain distance sent a card aimed at the blank
 * end of a wrapped row's second line up to the first line, which was closer.
 */
export function cardAt(point, cards) {
  const line = nearest(cards, (r) => gap(point.y, r.top, r.bottom));
  if (!line) return null;
  const { top, bottom } = line.rect;
  return nearest(
    cards.filter(({ rect }) => rect.top < bottom && rect.bottom > top),
    (r) => gap(point.x, r.left, r.right)
  ).id;
}

/**
 * Where a card coming in from outside goes: the place of the card it is over,
 * which moves along. Past the end of the last card means after it.
 */
export function entryIndex(point, cards, overId, column) {
  const i = cards.findIndex((c) => c.id === overId);
  if (i < 0) return cards.length;
  const { rect } = cards[i];
  const past = column ? point.y > rect.bottom : point.x > rect.right || point.y > rect.bottom;
  return i === cards.length - 1 && past ? i + 1 : i;
}
