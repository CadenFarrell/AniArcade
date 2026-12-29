import { useState } from 'react';
import DuelArt from './DuelArt';
import { Button, Card, GhostButton, Input } from '../../../shared/ui';
import { nameFinds } from '../../../shared/utils/character';

// The builder's tray cap, for its reason: a character list runs to thousands,
// so past this the screen says how many are hidden and search finds them.
const SHOWN = 120;

// Tap the ones that count: which characters to rank at all, or which of a big
// Love pile are the real top ones. Nothing is saved until the button.
export default function DuelChoose({ title, hint, cards, initial = [], min, onDone, onCancel }) {
  const [picked, setPicked] = useState(() => {
    const known = new Set(cards.map((c) => c.id));
    return new Set(initial.filter((id) => known.has(id)));
  });
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const found = q ? cards.filter((c) => nameFinds(`${c.title} ${c.subtitle}`.toLowerCase(), q)) : cards;
  const shown = found.slice(0, SHOWN);

  const toggle = (id) => setPicked((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  return (
    <Card padding="lg">
      <h2 className="font-display text-xl font-bold text-fg-strong">{title}</h2>
      <p className="mb-4 text-base text-fg-helper">{hint}</p>
      <Input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name or show…"
        aria-label="Search by name or show"
        className="mb-4 w-full"
      />
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {shown.map((card) => {
          const on = picked.has(card.id);
          return (
            <button
              key={card.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(card.id)}
              className={`focus-pop flex min-w-0 flex-col gap-1 rounded-pop-sm border-2 p-1.5 text-center
                transition-colors ${on ? 'border-pop-amber tint-pop-amber/20' : 'border-line bg-surface-2 hover:border-line-loud'}`}
            >
              <DuelArt card={card} className="h-24 w-full" />
              <span className="line-clamp-2 w-full break-words font-display text-sm font-extrabold leading-tight text-fg-strong">
                {card.title}
              </span>
              {card.subtitle && <span className="w-full truncate text-xs text-fg-helper">{card.subtitle}</span>}
            </button>
          );
        })}
      </div>
      {!shown.length && <p className="py-6 text-center text-base text-fg-helper">Nothing matches that search.</p>}
      {found.length > shown.length && (
        <p className="mt-3 text-center text-sm text-fg-helper">
          {found.length - shown.length} more not shown. Search to find them.
        </p>
      )}
      {/* Pinned, because the grid is long and the count is what you are watching. */}
      <div className="sticky bottom-0 -mx-6 -mb-6 mt-4 flex items-center justify-center gap-3 rounded-b-pop
        border-t border-line bg-surface px-6 py-4">
        <Button size="lg" disabled={picked.size < min} onClick={() => onDone([...picked])}>
          {picked.size < min ? `Pick at least ${min}` : `Rank these ${picked.size}`}
        </Button>
        {onCancel && <GhostButton onClick={onCancel}>Cancel</GhostButton>}
      </div>
    </Card>
  );
}
