import { useMemo, useState } from 'react';
import { Card, Icon, Input } from '../../../shared/ui';
import { categoryText } from '../answers';
import { categoryId, openCategories } from '../deal';
import { currentOffers } from '../rules';

// The opener's choice of category, before the bidding. Both modes start with
// the round's offers; 'any' adds every other category the table's lists support,
// in sections that open one at a time, with a box that searches them all
// (AniTag's CategoryPicker layout, for its reason: a long scrolling box is a
// scroll inside a scroll on a phone).
//
// One press takes a category, with no confirm step: unlike AniTag's clause, a
// slip here costs nobody a secret, and the pick clock is running online.
// Every button is named "Pick “…”", which the bots and tests press.

const SECTIONS = [
  ['cast', 'Characters from a show'],
  ['mains', 'Main characters from a show'],
  ['studio', 'Studios'],
  ['year', 'Years'],
  ['genre', 'Genres'],
  ['tag', 'Tags'],
  ['hair', 'Hair colours'],
  ['eyes', 'Eye colours'],
];
// A long list opens a couple of hundred shows; past this, typing finds the rest.
const MAX_SHOWN = 40;

const sentence = (cat) => {
  const text = categoryText(cat);
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export default function CategoryPick({ game, deal, index, onChoose }) {
  const [query, setQuery] = useState('');
  const [openKind, setOpenKind] = useState(null);
  const offers = currentOffers(game, deal);
  const any = game.pick === 'any';
  const all = useMemo(
    () => (any && index
      ? openCategories(game, deal, index).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
      : []),
    [any, game, deal, index],
  );
  const q = query.trim().toLowerCase();
  const groups = SECTIONS
    .map(([kind, name]) => ({ kind, name, items: all.filter((c) => c.kind === kind && (!q || categoryText(c).toLowerCase().includes(q))) }))
    .filter((g) => g.items.length);

  const chips = (items) => (
    <>
      <div className="flex flex-wrap gap-2">
        {items.slice(0, MAX_SHOWN).map((c) => (
          <button
            key={categoryId(c)}
            type="button"
            aria-label={`Pick “${sentence(c)}”`}
            onClick={() => onChoose(c)}
            className="focus-pop rounded-pop-sm border-2 border-line bg-wash-soft px-3 py-2 text-left
              text-base text-fg-strong [overflow-wrap:anywhere]"
          >
            {c.label}
          </button>
        ))}
      </div>
      {items.length > MAX_SHOWN && (
        <p className="mt-2 text-sm text-fg-helper">{items.length - MAX_SHOWN} more. Type to find one.</p>
      )}
    </>
  );

  return (
    <>
      <div className="mb-5 flex flex-col gap-3">
        {offers.map((c) => (
          <button
            key={categoryId(c)}
            type="button"
            aria-label={`Pick “${sentence(c)}”`}
            onClick={() => onChoose(c)}
            className="btn-pop focus-pop border-ink bg-surface px-4 py-4 text-center font-display text-xl
              font-bold leading-tight text-fg-strong [overflow-wrap:anywhere]"
          >
            {sentence(c)}
          </button>
        ))}
      </div>
      {any && all.length > 0 && (
        <Card title="Or pick any" padding="md" className="mb-6">
          <Input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search categories"
            placeholder="Search shows, studios, years…"
            autoComplete="off"
          />
          {groups.length === 0 && <p className="mt-3 text-fg-body">Nothing matches. Try another word.</p>}
          <div className="mt-3 space-y-2">
            {groups.map((g) => {
              if (q) {
                return (
                  <section key={g.kind} aria-label={g.name} className="pt-1">
                    <h4 className="mb-2 font-display text-sm font-extrabold text-fg-helper">{g.name}</h4>
                    {chips(g.items)}
                  </section>
                );
              }
              const open = openKind === g.kind;
              return (
                <section key={g.kind} aria-label={g.name} className="rounded-pop-sm border-2 border-line">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenKind(open ? null : g.kind)}
                    className="focus-pop flex w-full items-center justify-between gap-3 rounded-pop-sm
                      px-3 py-2.5 text-left font-display text-base font-extrabold text-fg-strong"
                  >
                    <span>{g.name} <span className="text-fg-helper">({g.items.length})</span></span>
                    <Icon name="chevron" className={`text-fg-icon transition-transform ${open ? 'rotate-90' : ''}`} />
                  </button>
                  {open && <div className="px-3 pb-3 pt-1">{chips(g.items)}</div>}
                </section>
              );
            })}
          </div>
        </Card>
      )}
    </>
  );
}
