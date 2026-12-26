import { useMemo, useState } from 'react';
import { Button, Card, Icon, Input } from '../../../shared/ui';
import { preferFresh, readRecentDeals } from '../../../shared/utils/recentDeals';
import {
  MAX_LABEL_LEN, groupSuggestions, normalizeCustomCategory, publishable,
} from '../categories';

/**
 * The table picks one player's clause while that player looks away.
 *
 * ONE BOX, TWO WAYS IN, ONE COMMIT. Type a clause of your own, or type towards
 * one of the built-ins and take it — and they leave through the same button,
 * because the thing being committed is the same kind of thing either way.
 * rules.js never learns which it was (toSpec accepts an id or a whole
 * definition, exactly as it does for a dealt one), so nothing downstream
 * branches.
 *
 * WHICH IT IS, IS DERIVED RATHER THAN REMEMBERED. If the text in the box is
 * exactly a built-in's label, it travels as that built-in's id; anything else
 * travels as a written clause. That removes the `choice`/`draft` pair this
 * screen used to hold and the "which did they mean" question that came with it
 * — two pieces of state for one decision is how a picker ends up committing the
 * thing the player had typed over.
 *
 * EVERY CLAUSE IS HERE, IN SECTIONS THAT OPEN ONE AT A TIME; typing searches
 * them all and shows the matches opened. It was a typeahead over a shuffled six
 * with "Show others", which made finding a good clause slow, then briefly the
 * whole list in a scrolling box, which on a phone was a scroll inside a scroll
 * (Caden, 2026-12-26). The text box does not take focus on arrival: a phone's
 * keyboard would cover the sections. Which one is open is this mount's alone,
 * and a shared device's Handoff unmounts it, so it never hints at the last pick.
 *
 * TYPING FILTERS; TAKING ONE DOES NOT. `filter` is separate from `draft` so a
 * tap marks the clause where it stands instead of collapsing the list to it.
 *
 * SELECT THEN CONFIRM, rather than tapping a suggestion to commit it. This is
 * the single irreversible tap of the whole round — there is no unpicking a
 * clause once the table starts answering against it — so a one-tap commit on a
 * phone is a misfire waiting to happen.
 *
 * "DEAL ONE AT RANDOM" FILLS THE BOX RATHER THAN COMMITTING, for the same
 * reason: it is a suggestion the table can take or type over, and it leaves
 * through the same button as everything else. It skips `takenLabels` — the
 * clauses already locked in this round — and whatever is in the box now, so
 * pressing it again is always a different one.
 *
 * WHAT THIS DEVICE USED LATELY IS DIMMED AND LAST under its heading, still
 * there to take. On a shared device `recent` must come from the START of the
 * round (see LocalSession): read any later, it would dim the clause just picked
 * for the player now holding the phone, and hand them their answer.
 *
 * A CLAUSE WRITTEN HERE IS NOT SAVED TO THIS DEVICE'S LIST, deliberately.
 * CategoryEditor on the setup screen is where you build a collection you keep;
 * this is one round, mid-game, and quietly growing somebody's saved list every
 * time they improvise would make that list unusable within a session or two.
 * Anything worth keeping gets written once in the editor and then appears at
 * the top of `suggestions` forever.
 */
export default function CategoryPicker({
  suggestions = [], noun = 'card', onPick, busy = false,
  title = 'Their category', commitLabel = 'Lock in', takenLabels = [],
  recent: given = null,
}) {
  const [draft, setDraft] = useState('');
  const query = draft.trim().toLowerCase();
  const [filter, setFilter] = useState('');
  // Written ones start open; without any, everything starts closed.
  const [openName, setOpenName] = useState('Your own');
  // Online the picker reads its own device's memory, once per mount.
  const [own] = useState(() => given ?? readRecentDeals('anitag'));
  const recent = given ?? own;
  const groups = useMemo(
    () => groupSuggestions(suggestions, { query: filter, recent }),
    [suggestions, filter, recent],
  );
  const searching = filter.trim() !== '';
  const isOpen = (g) => searching || g.name === openName;
  const anyStale = groups.some((g) => isOpen(g) && g.items.some((c) => c.stale));

  // Exact-label match: a player who typed a clause out in full should still
  // get the built-in.
  const exact = suggestions.find((c) => c.label.toLowerCase() === query) ?? null;
  const written = normalizeCustomCategory({ label: draft });
  const spec = query ? (exact ?? written) : null;

  const commit = () => {
    if (!spec || busy) return;
    // A built-in travels as its id and a written one as its whole definition —
    // the asymmetry getCategory resolves, and the reason is that every device
    // ships every built-in while a written one has been seen by exactly one.
    // A written one leaves as `publishable`, so this device's own bookkeeping
    // (whether it has been played) never reaches the room.
    onPick(exact && exact.id && !exact.custom ? exact.id : (spec.custom ? publishable(spec) : spec));
    // Cleared so that, online, the box is ready for a counter-proposal rather
    // than still holding the one everybody is now looking at above it.
    setDraft('');
    setFilter('');
  };

  const dealRandom = () => {
    const skip = new Set([...takenLabels, draft.trim()].map((l) => l.toLowerCase()));
    const open = suggestions.filter((c) => !skip.has(c.label.toLowerCase()));
    const from = preferFresh(open.length ? open : suggestions, (c) => c.id, recent);
    if (!from.length) return;
    setFilter('');
    setDraft(from[Math.floor(Math.random() * from.length)].label);
  };

  const chips = (items) => (
    <div className="flex flex-wrap gap-2">
      {items.map((c) => {
        const chosen = c.label.toLowerCase() === query;
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={chosen}
            onClick={() => setDraft(c.label)}
            className={`focus-pop rounded-pop-sm border-2 px-3 py-2 text-left text-base
              transition-colors ${chosen
                ? 'border-pop-pink bg-pop-pink/15 text-fg-strong'
                : `border-line hover:text-fg-strong ${c.stale
                  ? 'text-fg-subtle' : 'bg-wash-soft text-fg-strong'}`}`}
          >
            {c.custom && <Icon name="pencil" label="Your own" className="mr-1.5 text-pop-purple" />}
            {c.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      <Card title={title} padding="md" className="mb-6">
        <Input
          value={draft}
          onChange={(e) => { setDraft(e.target.value); setFilter(e.target.value); }}
          onKeyDown={(e) => { if (e.key === 'Enter') commit(); }}
          maxLength={MAX_LABEL_LEN}
          aria-label={`${title} — type one or search the list`}
          placeholder={noun === 'show' ? 'e.g. Has a terrible dub' : 'e.g. Wears a hat'}
          autoComplete="off"
          className="text-lg"
        />
        <Button variant="secondary" size="md" className="mt-3" onClick={dealRandom}>
          Deal one at random
        </Button>
        {groups.length === 0 && (
          <p className="mt-3 text-base text-fg-body">Not on the list, so this one is your own.</p>
        )}
        <div className="mt-3 space-y-2">
          {groups.map((g) => {
            if (searching) {
              return (
                <section key={g.name} aria-label={g.name} className="pt-1">
                  <h4 className="mb-2 font-display text-sm font-extrabold text-fg-helper">{g.name}</h4>
                  {chips(g.items)}
                </section>
              );
            }
            const open = isOpen(g);
            const holdsPick = g.items.some((c) => c.label.toLowerCase() === query);
            return (
              <section
                key={g.name}
                aria-label={g.name}
                className={`rounded-pop-sm border-2 ${holdsPick ? 'border-pop-pink' : 'border-line'}`}
              >
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenName(open ? null : g.name)}
                  className="focus-pop flex w-full items-center justify-between gap-3 rounded-pop-sm
                    px-3 py-2.5 text-left font-display text-base font-extrabold text-fg-strong"
                >
                  <span>
                    {g.name} <span className="text-fg-helper">({g.items.length})</span>
                    {holdsPick && <span className="sr-only">, has your choice</span>}
                  </span>
                  <Icon name="chevron" className={`text-fg-icon transition-transform ${open ? 'rotate-90' : ''}`} />
                </button>
                {open && <div className="px-3 pb-3 pt-1">{chips(g.items)}</div>}
              </section>
            );
          })}
        </div>
        {anyStale && <p className="mt-3 text-sm text-fg-subtle">Dimmed ones were used lately.</p>}
        <p className="mt-3 text-sm text-fg-subtle">
          Write anything you can answer yes or no to.
        </p>
      </Card>

      {/* Commits the NORMALIZED value, never the raw draft: a 60-character draft
          is stored as 48, so a button promising the draft would promise a clause
          the game will not play. Same discipline CategoryEditor keeps — and it
          replaces a third card that did nothing but echo the same string. */}
      <Button variant="success" size="lg" fullWidth disabled={!spec || busy} onClick={commit}>
        {busy ? 'Saving…' : (spec ? `${commitLabel} “${spec.label}”` : commitLabel)}
      </Button>
    </>
  );
}
