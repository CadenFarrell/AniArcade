import { useEffect, useRef, useState } from 'react';
import { BACK, useBrowserBack } from '../shared/hooks/useBrowserBack';
import { Button } from '../shared/ui';
import { GROUP_SIZES, readSurprise } from './surprise';

const MOST = GROUP_SIZES[GROUP_SIZES.length - 1];

// The banner's buttons: "Surprise me" beside `children` (the Tutorial button), all of which
// "How many of you?" takes the place of until it is answered. The banner's height is fixed, so
// the board never moves. The last answer is marked and takes the focus, so for the same group
// it is Enter twice.
export default function SurpriseMe({ onPlayers, children }) {
  const [asking, setAsking] = useState(false);
  const [last, setLast] = useState(null);
  const row = useRef(null);
  const moved = useRef(false);

  // The pressed button is gone once the row swaps, which would drop a keyboard player at the
  // top of the page. Not on mount: the hub must not open with its focus here.
  useEffect(() => {
    if (!moved.current) return;
    (row.current?.querySelector('[aria-pressed="true"]') ?? row.current?.querySelector('button'))
      ?.focus({ preventScroll: true });
  }, [asking]);
  const ask = (on) => {
    moved.current = true;
    if (on) setLast(readSurprise().players);
    setAsking(on);
  };
  useBrowserBack(asking ? () => ask(false) : null, BACK.DIALOG);

  return (
    <div ref={row} className="flex items-center gap-2">
      {asking ? (
        // Escape is a shortcut for the keyboard only: the row covers nothing, so it needs no way out.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <div
          role="group"
          aria-label="How many of you?"
          onKeyDown={(e) => { if (e.key === 'Escape') ask(false); }}
          // Backed from `sm`, where it lies over the covers; on a phone it is on the banner's dark half.
          className="flex items-center gap-1.5 sm:rounded-pop sm:border sm:border-ink sm:bg-surface sm:p-1.5 sm:pl-3"
        >
          <span aria-hidden="true" className="mr-1 font-display text-sm font-bold text-fg-strong">
            {/* A narrow phone has room for the short half only. */}
            How many<span className="hidden sm:inline"> of you</span>?
          </span>
          {GROUP_SIZES.map((n) => (
            <Button
              key={n}
              size="sm"
              variant={n === last ? 'neutral' : 'secondary'}
              aria-pressed={n === last}
              aria-label={`${n === MOST ? `${n}+` : n} ${n === 1 ? 'player' : 'players'}`}
              className={`min-w-10 px-2.5 ${n === last ? 'ring-2 ring-pop-purple' : ''}`}
              onClick={() => { ask(false); onPlayers(n); }}
            >
              {n === MOST ? `${n}+` : n}
            </Button>
          ))}
        </div>
      ) : (
        <>
          <Button size="sm" variant="secondary" className="sm:px-5 sm:py-3" onClick={() => ask(true)}>
            Surprise me
          </Button>
          {children}
        </>
      )}
    </div>
  );
}
