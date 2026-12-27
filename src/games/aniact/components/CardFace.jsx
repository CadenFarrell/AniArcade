import { useState } from 'react';
import { KIND_WORD } from '../copy';

/**
 * A card to act out: its picture beside its kind, its name and the line that
 * places it. One row, so three of them and the heading fit a phone without
 * scrolling (a square picture over the words put the third card below the
 * fold). A dead image falls back to the initial, so a broken link never leaves
 * a hole.
 */
export default function CardFace({ card }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="flex w-full items-center gap-3">
      <span aria-hidden="true" className="relative block h-24 w-20 shrink-0 overflow-hidden bg-surface-2">
        {card.imageUrl && !broken ? (
          <img
            src={card.imageUrl}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setBroken(true)}
            className="absolute inset-0 h-full w-full object-cover object-[50%_15%]"
          />
        ) : (
          <span className="absolute inset-0 grid place-items-center font-display text-4xl font-bold text-fg-ghost">
            {card.name.slice(0, 1)}
          </span>
        )}
      </span>
      <span className="block min-w-0 flex-1 py-2 pr-2 text-left">
        <span className="mb-1 inline-block rounded-md bg-pop-pine px-1.5 py-0.5 font-display text-xs font-bold text-paper">
          {KIND_WORD[card.kind]}
        </span>
        <span className="block text-xl font-bold leading-tight text-fg-strong [overflow-wrap:anywhere]">{card.name}</span>
        {card.detail && <span className="block text-xs text-fg-helper [overflow-wrap:anywhere]">{card.detail}</span>}
      </span>
    </span>
  );
}
