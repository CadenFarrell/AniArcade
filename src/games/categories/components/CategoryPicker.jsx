import { useMemo, useState } from 'react';
import { Button, Card, Combobox, GhostButton, Icon } from '../../../shared/ui';
import { preferFresh, readRecentDeals } from '../../../shared/utils/recentDeals';
import {
  MAX_LABEL_LEN, browseOrder, normalizeCustomCategory, publishable, seededRng,
} from '../categories';

// How many clauses the cold start puts on screen. A search box with nothing
// typed shows nothing, and "invent a category" is a much harder first move than
// "react to one" — so the empty state is a short strip to push off. Small on
// purpose: it is a prompt, not the list, and every other clause is one keystroke
// away.
const BROWSE_SIZE = 6;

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
 * A TYPEAHEAD RATHER THAN A SCROLLING WALL. It was a `max-h-72` list of two
 * dozen ungrouped buttons inside a page that already scrolled, with the confirm
 * button below it — which is the exact problem `Combobox` exists for, and which
 * AniGuess, AniTune and AniWave all solved by using it. Ranking stays here, as
 * that component's header requires: a clause is short and unstructured, so
 * "starts with" then "contains" is the whole of it.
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
 * THE STRIP IS A SHUFFLED PAGE, NOT THE LIST'S HEAD. It used to be the first
 * six suggestions — the same six every round, written categories first — so a
 * hot seat who had just picked for somebody else had seen most of what could
 * be picked for them. Now it is the whole eligible list shuffled once per
 * mount (a seed in state, so render stays pure), clauses this device has not
 * dealt lately first, and "Show others" turns the page. "Deal one at random"
 * prefers the fresh ones the same way: preferences, never filters.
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
}) {
  const [draft, setDraft] = useState('');
  const query = draft.trim().toLowerCase();
  // Read once per mount: what this device dealt lately, and a shuffle seed.
  const [recent] = useState(() => readRecentDeals('anitag'));
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const [page, setPage] = useState(0);
  const order = useMemo(
    () => browseOrder(suggestions, recent, seededRng(seed)),
    [suggestions, recent, seed],
  );
  const pages = Math.max(1, Math.ceil(order.length / BROWSE_SIZE));
  const strip = order.slice((page % pages) * BROWSE_SIZE, (page % pages) * BROWSE_SIZE + BROWSE_SIZE);

  const ranked = useMemo(() => {
    if (!query) return [];
    const starts = [];
    const contains = [];
    for (const c of suggestions) {
      const label = c.label.toLowerCase();
      // An exact match is a decision already made, and offering it back is a
      // dropdown containing the line you are looking at — which is what taking
      // one off the browse strip below produced, since filling the box counts
      // as typing.
      if (label === query) continue;
      if (label.startsWith(query)) starts.push(c);
      else if (label.includes(query)) contains.push(c);
    }
    return [...starts, ...contains].slice(0, 8);
  }, [suggestions, query]);

  // Exact-label match against the WHOLE list rather than the ranked slice: a
  // player who typed a clause out in full should still get the built-in, even
  // if it ranked below the cut.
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
  };

  const dealRandom = () => {
    const skip = new Set([...takenLabels, draft.trim()].map((l) => l.toLowerCase()));
    const open = suggestions.filter((c) => !skip.has(c.label.toLowerCase()));
    const from = preferFresh(open.length ? open : suggestions, (c) => c.id, recent);
    if (!from.length) return;
    setDraft(from[Math.floor(Math.random() * from.length)].label);
  };

  return (
    <>
      <Card title={title} padding="md" className="mb-6">
        <Combobox
          value={draft}
          onChange={setDraft}
          suggestions={ranked}
          onSelect={(c) => setDraft(c.label)}
          onSubmit={commit}
          optionKey={(c) => c.id}
          renderOption={(c) => (
            <span className="min-w-0 flex-1 truncate text-base text-fg-strong">
              {c.custom && <Icon name="pencil" label="Your own" className="mr-2 text-pop-purple" />}
              {c.label}
            </span>
          )}
          maxLength={MAX_LABEL_LEN}
          ariaLabel={`${title} — type one or search the list`}
          placeholder={noun === 'show' ? 'e.g. Has a terrible dub' : 'e.g. Wears a hat'}
          autoFocus
        />
        <Button variant="secondary" size="md" className="mt-3" onClick={dealRandom}>
          Deal one at random
        </Button>
        {/* The cold start. Only while the box is empty, because once somebody is
            typing the dropdown is a better answer to the same need. */}
        {!query && (
          <div className="mt-3 flex flex-wrap gap-2">
            {strip.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setDraft(c.label)}
                className="focus-pop rounded-pop-sm border-2 border-line bg-wash-soft px-3 py-2
                  text-left text-base text-fg-strong transition-colors hover:text-fg-strong"
              >
                {c.custom && <Icon name="pencil" label="Your own" className="mr-1.5 text-pop-purple" />}
                {c.label}
              </button>
            ))}
            {pages > 1 && (
              <GhostButton onClick={() => setPage((p) => p + 1)}>Show others</GhostButton>
            )}
          </div>
        )}
        <p className="mt-3 text-sm text-fg-subtle">
          Anything the table can rule on — nothing here is checked against a database, so a
          clause no anime site could ever know is exactly the point.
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
