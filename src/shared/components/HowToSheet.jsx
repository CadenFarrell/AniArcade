import { useEffect, useState } from 'react';
import { Badge, Button } from '../ui';
import Kachi from './Kachi';
import Sheet, { SheetList } from './Sheet';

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
// read. The window itself is Sheet.jsx.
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
    <Sheet
      title="How to play"
      aside={game.title}
      label="The rules"
      onClose={onClose}
      intro={howTo ? (
        <>
          {first && <Kachi look="rest-grin" place="sheet">Read this once and you might even beat me.</Kachi>}
          <p className="mb-2 text-base text-fg-strong">{howTo.goal}</p>
          {howTo.players && <Badge>{howTo.players}</Badge>}
        </>
      ) : (
        <p className="text-fg-body">
          {failed
            ? 'The rules couldn’t load. Check your connection and open How to play again.'
            : 'Loading the rules…'}
        </p>
      )}
      footer={(
        <>
          <Button variant="primary" size="xl" fullWidth onClick={onClose}>Got it</Button>
          {onFeedback && (
            <p className="mt-2 flex flex-wrap items-center justify-center gap-x-1 text-sm text-fg-subtle">
              <span>Something unclear?</span>
              <TextLink onClick={onFeedback}>Send feedback</TextLink>
            </p>
          )}
        </>
      )}
    >
      {howTo?.sections.map((section) => (
        <SheetList key={section.title} title={section.title} items={section.items} />
      ))}
    </Sheet>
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
