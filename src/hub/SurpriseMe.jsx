import { useEffect, useRef, useState } from 'react';
import { Button } from '../shared/ui';
import { GROUP_SIZES, readSurprise } from './surprise';

const MOST = GROUP_SIZES[GROUP_SIZES.length - 1];

// The one control over the board: "Surprise me", which turns into "How many of you?" and back.
// In the same row at the same height, so the board never moves. The last answer is
// marked and takes the focus, so for the same group it is Enter twice.
export default function SurpriseMe({ onPlayers }) {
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

  return (
    <div ref={row} className="mb-5 flex min-h-11 items-center justify-center">
      {asking ? (
        // Escape is a shortcut for the keyboard only: the row covers nothing, so it needs no way out.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <div
          role="group"
          aria-label="How many of you?"
          onKeyDown={(e) => { if (e.key === 'Escape') ask(false); }}
          className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
        >
          <span aria-hidden="true" className="mr-1 font-display text-sm font-bold text-fg-strong">
            How many of you?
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
        <Button size="sm" variant="secondary" onClick={() => ask(true)}>Surprise me</Button>
      )}
    </div>
  );
}
