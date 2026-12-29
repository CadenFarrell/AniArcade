import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { useStripSize } from '../hooks/useStripSize';
import { STRIP_WRAPS } from '../utils/boardFit';
import { TRAY, zoneId } from '../utils/tierDrop';
import { Badge, Button, Input } from '../../../shared/ui';
import { nameFinds } from '../../../shared/utils/character';
import { TrayTile } from './TierTile';

// The unplaced cards, always on screen with the board: a card has to be
// draggable to any row, and under the board it was a screen or two away from the
// top one. On a computer they stand beside it, on a phone in a strip pinned
// under it that one swipe slides sideways. The edge facing the board drags to
// show more of either. The cards are the board's size in both: one that changed
// size on its way to a row would land beside the gap it was shown.

// Above this the strip shows a search-filtered window instead of everything.
// A character pool runs to a few thousand cards, and the honest fix is to say
// so rather than to quietly render the first N (see the note in the strip) or
// to pull in a virtualization library this app has never needed.
const TRAY_CAP = 120;

export default function TierTray({ cards, held, heldPlaced, draggingId, onTile, onPutBack, onPutDown }) {
  const [query, setQuery] = useState('');
  const panel = useRef(null);
  const { side, size, min, max, handlers } = useStripSize(panel);
  const { setNodeRef, isOver } = useDroppable({ id: zoneId(TRAY) });

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cards;
    const starts = (c) => c.title.toLowerCase().startsWith(q);
    // A title that starts with it first, because Enter takes the first card.
    return cards
      .filter((c) => nameFinds(`${c.title} ${c.subtitle}`.toLowerCase(), q))
      .sort((a, b) => starts(b) - starts(a));
  }, [cards, query]);
  const shown = matches.slice(0, TRAY_CAP);
  const hidden = matches.length - shown.length;

  // Enter picks up the top match, so a whole list can be placed as type, Enter,
  // click a row, type the next. The box is gone while a card is held, so focus
  // is handed to "Cancel" and brought back once the card has landed: not on a
  // phone, where that would throw the keyboard up over the board.
  const box = useRef(null);
  const putDown = useRef(null);
  const bySearch = useRef(false);
  const holding = Boolean(held);
  useEffect(() => {
    if (!bySearch.current) return;
    if (holding) {
      putDown.current?.focus({ preventScroll: true });
      return;
    }
    bySearch.current = false;
    if (!window.matchMedia?.('(pointer: coarse)')?.matches) box.current?.focus({ preventScroll: true });
  }, [holding]);
  const onSearchKey = (e) => {
    if (e.key !== 'Enter' || e.repeat || !query.trim() || !shown[0]) return;
    // Or the same press goes on to click "Cancel", which has focus by then.
    e.preventDefault();
    bySearch.current = true;
    setQuery('');
    onTile(shown[0].id);
  };

  // How much room the board leaves (TierBoard.css). On the page and not in
  // state, or every pixel of a resize would draw the whole board again.
  useLayoutEffect(() => {
    const { style } = document.documentElement;
    if (side) style.setProperty('--strip-width', `${size}px`);
    else style.setProperty('--strip-height', `${panel.current.offsetHeight}px`);
  }, [side, size, cards.length]);
  useEffect(() => () => {
    for (const name of ['--strip-width', '--strip-height']) document.documentElement.style.removeProperty(name);
  }, []);

  // Once made, a resize reuses these instead of drawing up to 120 cards a pixel.
  const heldId = held?.id;
  const tiles = useMemo(() => shown.map((card) => (
    <TrayTile key={card.id} card={card} held={heldId === card.id} onTap={() => onTile(card.id)} />
  )), [shown, heldId, onTile]);

  const over = isOver && draggingId;
  return (
    // z-30, as StartBar: over the page, under the top bar and every dialog.
    // Down to the bottom edge, never floating above it: a card let go in a gap
    // under the panel would land on a row nobody can see.
    <section
      ref={panel}
      data-strip={side ? 'side' : 'under'}
      aria-label="Unplaced cards"
      className={`tier-strip fixed z-30 bg-surface shadow-pop transition-colors ${over ? 'border-pop-amber' : 'border-ink'}`}
      // Brighter than a panel's usual edge: the board it lies over is the same colour.
      style={over ? undefined : { borderColor: 'var(--color-line-loud)' }}
    >
      {(side || cards.length > 0) && (
        <div
          role="slider"
          tabIndex={0}
          aria-orientation={side ? 'horizontal' : 'vertical'}
          aria-label={`${side ? 'Width' : 'Height'} of the unplaced cards`}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={size ?? min}
          title="Drag to resize"
          {...handlers}
          className="tier-strip-handle focus-pop grid touch-none place-items-center rounded-pop-sm text-fg-icon hover:text-fg-strong"
        >
          <span aria-hidden="true" className="rounded-full" style={{ background: 'currentColor' }} />
        </div>
      )}
      <div className="tier-strip-body">
        <div className="tier-strip-head">
          <h2 className={`font-display text-lg font-extrabold text-fg-strong ${held ? 'sr-only' : 'flex flex-shrink-0 items-center gap-2'}`}>
            Unplaced <Badge tone="amber">{cards.length}</Badge>
          </h2>
          <p role="status" className={held ? 'min-w-0 flex-1 text-sm text-fg-helper' : 'sr-only'}>
            {held && (
              // Two lines, the name cut to one: a long title used to wrap into
              // the buttons and leave the hint hanging off its end.
              <>
                <strong className="block truncate text-fg-strong">Holding {held.title}</strong>
                <span className="block">Choose where it goes.</span>
              </>
            )}
          </p>
          {held ? (
            <>
              {heldPlaced && <Button variant="neutral" size="sm" onClick={onPutBack}>Unplace</Button>}
              <Button ref={putDown} variant="neutral" size="sm" sound="back" onClick={onPutDown}>Cancel</Button>
            </>
          ) : cards.length > 0 && (
            <Input
              ref={box}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onSearchKey}
              placeholder="Search unplaced…"
              aria-label="Search unplaced cards"
              className="min-w-0 flex-1"
            />
          )}
        </div>

        {/* One height however many are left, so it never moves under a card being
            dragged to it. Only a finished list gives the screen back, and a card
            brought over it opens it again. */}
        <div
          ref={setNodeRef}
          data-strip-cards
          className={`tier-strip-cards flex gap-1.5 overflow-x-auto overflow-y-auto rounded-pop-sm transition-colors sm:flex-wrap
            ${over ? 'bg-pop-amber/10' : ''}`}
          style={side ? undefined : {
            ...(cards.length ? (size && { height: size }) : { height: 40 }),
            // Taller than a row, a phone's strip fills down instead of sideways.
            ...(size >= STRIP_WRAPS ? { flexWrap: 'wrap' } : null),
          }}
        >
          {tiles}
          {/* Said out loud rather than silently truncated: a strip that shows the
              first 120 of two thousand looks identical to one that is complete. */}
          {hidden > 0 && (
            <p className="w-40 flex-shrink-0 text-center text-sm text-fg-helper">
              {hidden} more not shown. Search to narrow it down.
            </p>
          )}
          {!shown.length && (
            <p className="px-2 py-2 text-sm text-fg-subtle">
              {cards.length ? 'Nothing matches that search.' : 'Everything is placed.'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
