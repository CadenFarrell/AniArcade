import { useDraggable } from '@dnd-kit/core';
import { defaultAnimateLayoutChanges, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CARD_HEIGHT } from '../utils/tierDrop';
import { Icon } from '../../../shared/ui';

// The cards of the tier board: one look (Tile), and the two ways it is picked
// up. A placed card is sortable, so it moves aside for another; an unplaced one
// is only draggable, because the strip has no order of its own to change.

// The default slides cards only within the row a drag began in. Here a card
// arrives from other rows too (hooks/useTierDrag.js), and has to push the same.
const slide = (args) => defaultAnimateLayoutChanges({ ...args, wasDragging: true });

export function SortableTile({ card, held, wide, onTap, onEject }) {
  const {
    attributes, listeners, setNodeRef, transform, transition, isDragging, index, newIndex,
  } = useSortable({ id: card.id, animateLayoutChanges: slide });

  return (
    <Tile
      card={card}
      held={held}
      // The number belongs to the place, not the card: while others move aside
      // each shows the number it would have if you let go now.
      position={wide ? (newIndex >= 0 ? newIndex : index) + 1 : null}
      wide={wide}
      gap={isDragging}
      onTap={onTap}
      onEject={onEject}
      innerRef={setNodeRef}
      // Translate, not Transform, which also scales a card to its neighbour's box.
      style={{ transform: CSS.Translate.toString(transform), transition }}
      handleProps={{ ...attributes, ...listeners }}
    />
  );
}

export function TrayTile({ card, held, onTap }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: card.id });
  return (
    <Tile
      card={card}
      held={held}
      gap={isDragging}
      onTap={onTap}
      innerRef={setNodeRef}
      handleProps={{ ...attributes, ...listeners }}
    />
  );
}

/**
 * One card.
 *
 * TITLE-FIRST, NEVER IMAGE-ONLY. Seed and hand-entered profiles carry no
 * coverImageUrl at all — only an AniList import writes one — so a tiermaker-style
 * grid of covers renders as a wall of grey boxes for anyone who has not
 * imported. The art is a thumbnail on top of the name, not instead of it.
 *
 * EVERY CARD IS THE SAME SIZE, one-line name or two, because cards slide into
 * each other's places and a taller one would shove the line under it about.
 *
 * No `touch-none`: a swipe that starts on a card has to scroll the page. The
 * hold that lifts one instead must not also select its text or open the
 * browser's own long-press menu, hence `select-none` and the callout.
 */
export function Tile({
  card, held, position, wide, dragging, gap, onTap, onEject, innerRef, style, handleProps = {},
}) {
  // Two layouts, and every size class picked in one place per layout: mixing
  // `text-[11px]` and `text-sm` into one class string is a coin toss, because
  // Tailwind resolves conflicts by CSS order and not by the order they are written.
  const frame = wide
    ? 'flex h-full w-full min-w-0 items-center gap-2 p-1.5'
    : 'flex h-full w-full flex-col items-center justify-center gap-1 p-1.5';
  const art = wide ? 'h-10 w-10' : 'h-14 w-full';
  const name = wide
    ? 'min-w-0 flex-1 truncate text-sm'
    : 'line-clamp-2 w-full text-center text-[11px]';

  return (
    <div
      ref={innerRef}
      data-card={dragging ? undefined : card.id}
      style={{ WebkitTouchCallout: 'none', ...(wide ? null : { height: CARD_HEIGHT }), ...style }}
      className={`relative flex-shrink-0 select-none rounded-pop-sm border-2
        ${wide ? 'flex h-14 w-full items-center' : 'w-24'}
        ${held || gap ? 'border-pop-amber bg-pop-amber/20' : 'border-line bg-surface-2'}
        ${gap ? 'border-dashed' : ''}
        ${dragging ? 'shadow-pop' : ''}`}
    >
      <button
        type="button"
        {...handleProps}
        onClick={onTap}
        aria-pressed={held}
        title={card.title}
        className={`focus-pop rounded-pop-sm text-left cursor-grab
          ${gap ? 'opacity-40' : ''} ${frame}`}
      >
        {position != null && (
          <span className="w-8 flex-shrink-0 text-center font-display text-base font-black text-pop-amber">
            {position}
          </span>
        )}
        {card.imageUrl ? (
          <img
            src={card.imageUrl}
            alt=""
            loading="lazy"
            draggable={false}
            className={`flex-shrink-0 rounded-sm border border-ink object-cover ${art}`}
          />
        ) : null}
        <span className={`font-display font-extrabold leading-tight text-fg-strong ${name}`}>
          {card.title}
        </span>
      </button>

      {/* A corner badge on a square tile, but an inline control on a full-width
          row — floating it off the corner of a row that spans the board leaves
          it hovering in the gap above, pointing at nothing. */}
      {onEject && (
        <button
          type="button"
          onClick={onEject}
          aria-label={`Return ${card.title} to the tray`}
          style={wide ? undefined : { top: -4, right: -4 }}
          className={`focus-pop grid place-items-center rounded-full border border-ink
            bg-surface font-black text-pop-red hover:bg-pop-red hover:text-paper
            ${wide
              ? 'mr-2 h-8 w-8 flex-shrink-0 text-sm'
              : 'absolute h-6 w-6 text-xs'}`}
        >
          <Icon name="cross" />
        </button>
      )}
    </div>
  );
}
