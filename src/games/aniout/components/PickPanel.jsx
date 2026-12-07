import { useState } from 'react';
import { StartBar } from '../../../shared/components/SetupLayout';
import { Button, Input } from '../../../shared/ui';
import { MAX_REASON_LEN } from '../rules';
import CardGrid from './CardGrid';

// One player's pick: who is out, then (with reasons on) why the rest belong,
// then Lock in. Owns its own draft, so a round only ever sees a locked pick;
// the caller keys it per round and per player, so a draft never carries over
// to the next person holding the device.
//
// Two ways to say why, by the set's `style`: choose one of four sentences, or
// TYPE it ("Type it" in settings, or a custom board whose cards could not
// supply decoys). A box rather than choices is the point of typing — four
// sentences can be worked out by elimination, a blank cannot — so the box
// offers no suggestions.
//
// Words the bots and tests press: a character radio (by name), a reason radio
// ("Reason: All …") or the "Why do the rest belong?" box, "Lock in".
//
// "Lock in" is pinned to the bottom in a StartBar, whose status line says what
// is still missing. Under the grid and four reasons it sat a full phone screen
// below the cards it locks. OutRound's Screen carries `pb-36!` to clear it.
export default function PickPanel({ set, reasonsOn, onLock }) {
  const [card, setCard] = useState(null);
  const [reason, setReason] = useState(null);
  const [text, setText] = useState('');
  const typed = reasonsOn && set.style === 'type';
  const complete = card != null && (!reasonsOn || (typed ? text.trim() !== '' : reason != null));

  const lock = () => {
    if (!complete) return;
    if (typed) onLock({ card, reason: -1, reasonText: text });
    else onLock({ card, reason: reasonsOn ? reason : -1 });
  };

  return (
    <>
      <CardGrid cards={set.cards} picked={card} onPick={setCard} />
      {reasonsOn && (
        <section className="mb-5" aria-labelledby="aniout-reason-heading">
          <h3 id="aniout-reason-heading" className="mb-2 font-display text-sm font-bold uppercase tracking-[0.2em] text-fg-helper">
            Why do the rest belong?
          </h3>
          {typed ? (
            <>
              <Input
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && lock()}
                maxLength={MAX_REASON_LEN}
                aria-label="Why do the rest belong?"
                placeholder="e.g. all MAPPA, or all from 2019"
                autoComplete="off"
              />
              <p className="mt-2 text-sm text-fg-helper">
                Name the thing itself — the studio, the year, the voice actor. The table can accept a near miss.
              </p>
            </>
          ) : (
            <div className="grid gap-2" role="radiogroup" aria-labelledby="aniout-reason-heading">
              {set.reasons.map((r, i) => {
                const on = reason === i;
                return (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={`Reason: ${r}`}
                    onClick={() => setReason(i)}
                    className={`btn-pop focus-pop rounded-pop-sm! px-3 py-2.5 text-left
                      ${on ? 'border-ink bg-ink text-paper' : 'border-ink bg-surface text-fg-strong hover:bg-surface-2'}`}
                  >
                    <span className="[overflow-wrap:anywhere]">{r}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}
      <StartBar width="md" status={statusOf(card != null, reasonsOn, typed, complete)} ready={complete}>
        <Button variant="primary" size="lg" disabled={!complete} onClick={lock}>
          Lock in
        </Button>
      </StartBar>
    </>
  );
}

function statusOf(picked, reasonsOn, typed, complete) {
  if (!picked) return 'Pick who’s out.';
  if (!complete) return typed ? 'Now type why the rest belong.' : 'Now pick why the rest belong.';
  return 'Ready. Lock it in.';
}
