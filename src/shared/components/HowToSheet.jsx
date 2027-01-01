import { useEffect, useState } from 'react';
import { Badge, Button, Modal } from '../ui';
import Kachi from './Kachi';

// A game's rules, as one dialog: the goal, a round, the scoring, and only the
// settings that change how it plays. The text is the game's own `howTo.js`
// (the descriptor's `howTo` loader), built from its rules.js constants, so a
// retuned number reaches the sheet without anyone remembering to edit it.
//
// Opened from "How to play" in the top bar on every screen of a game — cover,
// setup, a round, the lobby, results — and from the cover page's own button,
// and by itself the first time a game is opened on a device
// (hub/howToSeen.js). All from HubScreen, which is the one place that knows
// which game is open; nothing in a game had to change.
//
// ONE PAGE (Caden, 2026-12-26). It was paged, a section at a time, from when
// the sheets were long; every page was drawn as tall as the longest, which left
// most of them blank, and "Got it" was a small link until the last. A sheet is
// 150 words at most now (hub/howTo.test.js), so the whole of it is one short
// read, in two columns on a computer. The panel is capped to the screen and only the rules scroll, on a phone
// too small for them, so the heading and "Got it" are always in view.
//
// Exactly one button named "Got it": the playtest bots close the sheet by it
// (playtest/core/generic.js's closeRulesSheet).
//
// `first`: the first sheet this device has ever shown, which Kachi has a word about.
// Inside the part that scrolls, so it never costs a small phone a rule.
export default function HowToSheet({ game, first = false, onClose, onFeedback }) {
  const [state, setState] = useState({ howTo: null, failed: false });

  // Usually already here: preloadGames fetched it at idle, and a resolved
  // import() answers on the next tick. A failure is a dropped connection, not
  // a crash, so it says so rather than throwing into the game's boundary.
  useEffect(() => {
    let live = true;
    Promise.resolve()
      .then(() => game.howTo())
      .then((mod) => { if (live) setState({ howTo: mod.HOW_TO, failed: false }); })
      .catch(() => { if (live) setState({ howTo: null, failed: true }); });
    return () => { live = false; };
  }, [game]);

  const { howTo, failed } = state;

  return (
    // max-h-full against Modal's fixed scrim (inset-0, py-8): the panel never
    // runs past the screen, and the flex column hands any shortfall to the
    // rules alone.
    <Modal onClose={onClose} width="lg" className="flex max-h-full flex-col">
      {/* One line, name and all: every line up here costs a phone a rule. */}
      <div className="mb-2 flex shrink-0 flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="font-display text-2xl font-bold text-fg-strong sm:text-3xl">How to play</h2>
        <p className="font-display text-base font-bold text-fg-body">{game.title}</p>
      </div>

      {/* Focusable, so a keyboard can scroll it on a screen too short for it. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className="focus-pop min-h-0 flex-1 overflow-y-auto" role="region" aria-label="The rules" tabIndex={0}>
        {howTo ? (
          <>
            {first && <Kachi look="rest-grin" place="sheet">Read this once and you might even beat me.</Kachi>}
            <p className="mb-2 text-base text-fg-strong">{howTo.goal}</p>
            {howTo.players && <Badge>{howTo.players}</Badge>}
            {/* Two columns where there is room, so a computer never scrolls. */}
            <div className="mt-3 gap-x-6 sm:columns-2">
              {howTo.sections.map((section) => (
                <RulesCard key={section.title} title={section.title} items={section.items} />
              ))}
            </div>
          </>
        ) : (
          <p className="text-fg-body">
            {failed
              ? 'The rules couldn’t load. Check your connection and open How to play again.'
              : 'Loading the rules…'}
          </p>
        )}
      </div>

      <div className="mt-3 shrink-0">
        <Button variant="primary" size="xl" fullWidth onClick={onClose}>Got it</Button>
        {onFeedback && (
          <p className="mt-2 flex flex-wrap items-center justify-center gap-x-1 text-sm text-fg-subtle">
            <span>Something unclear?</span>
            <TextLink onClick={onFeedback}>Send feedback</TextLink>
          </p>
        )}
      </div>
    </Modal>
  );
}

// One section, boxed: a heading alone over plain lines did not read as separate
// parts (Caden's playtest, 2026-12-26). Not SheetSection, which Credits and
// Privacy share: those are prose to scroll, this is a card to glance at.
function RulesCard({ title, items }) {
  return (
    <section className="mb-3 break-inside-avoid overflow-hidden rounded-pop-sm border border-line-strong bg-surface-2">
      <h3 className="bg-ink px-3 py-1 font-display text-base font-bold text-paper">{title}</h3>
      {/* Bullets drawn by hand: list markers are styles nothing else on the hub's
          first screen uses, and its budget is full (.size-limit.js). */}
      <ul className="space-y-2 px-3 py-2 text-sm">
        {items.map((item) => (
          <li key={item} className="flex gap-2 leading-snug text-fg-body">
            <span aria-hidden="true" className="text-pop-pink">•</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// The sheet's quiet link.
function TextLink({ onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      // min-h-6: the 24px target floor (WCAG 2.5.8), as the hub's Credits link.
      className="focus-pop min-h-6 px-1 font-bold text-fg-body underline decoration-2 underline-offset-2
        hover:text-fg-strong"
    >
      {children}
    </button>
  );
}
