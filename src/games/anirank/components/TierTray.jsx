import { useEffect, useMemo, useRef, useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { useStripHeight } from '../hooks/useStripHeight';
import { STRIP_MIN, STRIP_WRAPS } from '../utils/stripHeight';
import { TRAY, zoneId } from '../utils/tierDrop';
import { Badge, GhostButton, Input } from '../../../shared/ui';
import { TrayTile } from './TierTile';

// The unplaced cards, in a strip pinned to the bottom of the screen: a card has
// to be draggable to any row, and under the board it was a screen or two away
// from the top one. A phone swipes one row of it sideways; a computer gets a box
// the mouse wheel scrolls, because a wheel cannot go sideways. Its top edge drags
// to show more cards or more board. The cards keep the board's size at any height:
// one that changed size on its way to a row would land beside the gap it was shown.

// Above this the strip shows a search-filtered window instead of everything.
// A character pool runs to a few thousand cards, and the honest fix is to say
// so rather than to quietly render the first N (see the note in the strip) or
// to pull in a virtualization library this app has never needed.
const TRAY_CAP = 120;

export default function TierTray({ cards, held, heldPlaced, draggingId, onTile, onPutBack, onPutDown }) {
  const [query, setQuery] = useState('');
  const { height, max, handlers } = useStripHeight();
  const panel = useRef(null);
  const { setNodeRef, isOver } = useDroppable({ id: zoneId(TRAY) });

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cards;
    const starts = (c) => c.title.toLowerCase().startsWith(q);
    // A title that starts with it first, because Enter takes the first card.
    return cards
      .filter((c) => `${c.title} ${c.subtitle}`.toLowerCase().includes(q))
      .sort((a, b) => starts(b) - starts(a));
  }, [cards, query]);
  const shown = matches.slice(0, TRAY_CAP);
  const hidden = matches.length - shown.length;

  // Enter picks up the top match, so a whole list can be placed as type, Enter,
  // click a row, type the next. The box is gone while a card is held, so focus
  // is handed to "Put down" and brought back once the card has landed: not on a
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
    // Or the same press goes on to click "Put down", which has focus by then.
    e.preventDefault();
    bySearch.current = true;
    setQuery('');
    onTile(shown[0].id);
  };

  // The board leaves this much room under itself, so its last row can always be
  // scrolled clear. Set on the page and not in state, or every pixel of a resize
  // would draw the whole board again.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--strip-height', `${panel.current.offsetHeight}px`);
  }, [height, cards.length]);
  useEffect(() => () => document.documentElement.style.removeProperty('--strip-height'), []);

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
      data-strip
      aria-label="Unplaced cards"
      className={`fixed inset-x-0 bottom-0 z-30 mx-auto max-w-4xl border bg-surface shadow-pop
        transition-colors ${over ? 'border-pop-amber' : 'border-ink'}`}
      style={{
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        borderBottomWidth: 0,
        // Brighter than a panel's usual edge: the board it lies over is the same colour.
        ...(over ? null : { borderColor: 'var(--color-line-loud)' }),
      }}
    >
      {cards.length > 0 && (
        <div
          role="slider"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label="Height of the unplaced cards"
          aria-valuemin={STRIP_MIN}
          aria-valuemax={max}
          aria-valuenow={height}
          title="Drag to resize"
          {...handlers}
          className="focus-pop grid w-full touch-none place-items-center rounded-pop-sm text-fg-icon hover:text-fg-strong"
          style={{ height: 24, cursor: 'ns-resize' }}
        >
          <span aria-hidden="true" className="rounded-full" style={{ width: 48, height: 5, background: 'currentColor' }} />
        </div>
      )}
      <div className="px-3 pb-3 sm:px-6">
        <div className="mb-2 flex h-14 items-center gap-3">
          <h2 className={`font-display text-lg font-extrabold text-fg-strong ${held ? 'sr-only' : 'flex flex-shrink-0 items-center gap-2'}`}>
            Unplaced <Badge tone="amber">{cards.length}</Badge>
          </h2>
          <p role="status" className={held ? 'min-w-0 flex-1 text-sm text-fg-helper' : 'sr-only'}>
            {held && (
              <><strong className="text-fg-strong">Holding {held.title}.</strong> Tap where it goes.</>
            )}
          </p>
          {held ? (
            <>
              {heldPlaced && <GhostButton onClick={onPutBack}>Put it back here</GhostButton>}
              <GhostButton ref={putDown} onClick={onPutDown}>Put down</GhostButton>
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
          className={`flex gap-1.5 overflow-x-auto overflow-y-auto rounded-pop-sm transition-colors sm:flex-wrap
            ${over ? 'bg-pop-amber/10' : ''}`}
          style={{
            height: cards.length ? height : 40,
            alignContent: 'flex-start',
            // Taller than a row, a phone's strip fills down instead of sideways.
            ...(height >= STRIP_WRAPS ? { flexWrap: 'wrap' } : null),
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
