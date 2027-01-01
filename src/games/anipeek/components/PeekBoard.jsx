import { useState } from 'react';
import { COLS, ROWS, TILES } from '../rules';
import { Button } from '../../../shared/ui';
import { useSoundCue } from '../../../shared/hooks/useSoundCue';

// How far apart the last covered tiles lift off at the reveal: fast enough to
// read as one unveiling, slow enough that the face comes out of the board.
// Scaled by the tile count so the whole cascade lasts about as long as it did
// on the 16-tile board at 45ms a tile (~0.7s), however fine the board gets.
const CASCADE_MS = Math.round((45 * 16) / TILES);

// The board's width, capped by the viewport's height less --peek-chrome (what
// sits above and below it in that phase), so the phase's own button stays on
// screen. AniFrame's FrameView does the same for its frame, and the board stays 2:3
// by narrowing. Measured by the browser bots on a Pixel 7 (412x839, what Chrome
// leaves of a phone), playtest 2026-12-10, where the 240px-wide board ran:
// - bidding: 38rem, ~230px tall, was enough while the board only had to show
//   its grid. The free tiles are what a bid is judged on, so the stepper,
//   Bid and Pass moved into a StartBar and the board took the room (2026-12-27).
//   31.5rem is the heading above plus that bar.
// - answering, and the steal: "Lock in" at 828-893px, with "<name>, who is it?" and the box.
//   34rem. Bought hint cards sit there too, so with hints on, 42rem.
// Peeking and the reveal pin their button in a StartBar and keep the full
// board, since the tiles are what the bidder presses and the reveal is the payoff.
// From `lg` the panel is BESIDE the board (RoundSplit), so the chrome is only what
// is above it and the pinned bar, and the board may grow to 24rem.
// FLOOR_PX keeps each of the five columns a 30px target on a landscape phone,
// which scrolls.
const FLOOR_PX = 150;
const FIT_CHROME = {
  bidding: '[--peek-chrome:31.5rem] lg:[--peek-chrome:31rem]',
  answering: '[--peek-chrome:34rem] lg:[--peek-chrome:24rem]',
  answeringHints: '[--peek-chrome:42rem] lg:[--peek-chrome:24rem]',
  // Peeking and the reveal: no cap until the board has a column of its own.
  open: '[--peek-chrome:0rem] lg:[--peek-chrome:27rem]',
};
const FIT_WIDTH = `min(100%, max(${FLOOR_PX}px, calc((100dvh - var(--peek-chrome)) * 2 / 3)))`;

// The portrait under its tiles — every screen of a round draws this one board.
//
// The picture is full colour, unlike the arcade's greyscale player faces
// (Portrait.jsx): colour is half of what makes a character recognisable from
// one square of hair, and greying it would make the game harder in a way no bid
// accounts for. Framed 2:3, AniList's own portrait shape, so no part of the
// image is cropped away where nobody could ever uncover it.
//
// **Nothing about the answer is on the page before the reveal.** The image's
// alt text is empty until then (a screen reader would otherwise read the name
// out), and the covered tiles are opaque blocks, not a filter over the image.
// Each covered tile's ink rule is an OUTSET box-shadow rather than a border, so
// it also paints over the sub-pixel seam where two tiles meet — a border inside
// each tile leaves that hairline of picture showing at some zoom levels.
//
// A tile is a button only for the player spending the bid (`onPick`), named
// "Uncover tile N" — those are the words the playtest bots press. Everyone else
// sees the same blocks, inert.
//
// A portrait that fails to load (a dead CDN link, a device offline — the
// service worker never caches another origin) leaves every tile covered and
// says so, with `onSkip` when a fresh card is still allowed.
//
// `free` is the tiles that started off (the deal's); `uncovered` the bought ones.
//
// `fit` (a FIT_CHROME key) caps the board by the viewport's height; off, it
// takes its column's width up to the max-w.
export default function PeekBoard({ imageUrl, name, free = [], uncovered = [], revealAll = false, onPick = null, onSkip = null, fit = null }) {
  const [broken, setBroken] = useState(false);
  // Reset when the card changes without a remount (a skip, the next round) —
  // setState during render, Avatar.jsx's pattern, so a broken picture cannot
  // poison the one after it.
  const [prevSrc, setPrevSrc] = useState(imageUrl);
  if (prevSrc !== imageUrl) {
    setPrevSrc(imageUrl);
    setBroken(false);
  }

  const open = new Set([...free, ...uncovered]);
  const failed = broken || !imageUrl;

  // The tiles that came off since the last render — a ghost of each lifts away
  // where it sat, so a peek is a tile coming off rather than a hole appearing.
  // Compared during render (state that follows a prop); a new card starts with
  // nothing lifting, so a skip or the next round never flies its first board's
  // tiles.
  const openKey = `${imageUrl}|${uncovered.join(',')}`;
  const [prevKey, setPrevKey] = useState(openKey);
  const [lifting, setLifting] = useState([]);
  if (prevKey !== openKey) {
    const sameCard = prevKey.split('|')[0] === imageUrl;
    const before = new Set(sameCard ? prevKey.split('|')[1].split(',').filter(Boolean).map(Number) : uncovered);
    setPrevKey(openKey);
    setLifting(uncovered.filter((i) => !before.has(i)));
  }
  // Every device hears a tile come off — the whole table is watching the
  // board, so it is a shared moment (styling.md's sound rule), not a press.
  useSoundCue('select', uncovered.length ? openKey : null);

  // A covered tile's face, drawn by the live tile and by its ghost alike.
  const face = (i) => (
    <>
      <span className="halftone pointer-events-none absolute inset-0 opacity-25" />
      <span className="relative font-display text-xs font-bold text-fg-subtle">{i + 1}</span>
    </>
  );
  const look = 'relative grid place-items-center bg-surface shadow-[0_0_0_1px_var(--color-line-strong)]';
  // tile-lift ends invisible and starts as the tile, so with the animation
  // removed (reduced motion) the ghost is simply gone. aria-hidden and never a
  // button: the bots and a screen reader see the board as it now is.
  const ghost = (i, delayMs = 0) => (
    <span
      key={i}
      aria-hidden="true"
      style={delayMs ? { animationDelay: `${delayMs}ms` } : undefined}
      className={`${look} tile-lift z-10`}
    >
      {face(i)}
    </span>
  );

  return (
    <figure
      className={`relative mx-auto mb-5 aspect-[2/3] w-full max-w-[15rem] overflow-hidden rounded-pop border border-ink
        bg-surface-2 shadow-pop sm:max-w-[17rem] lg:max-w-[24rem] ${FIT_CHROME[fit ?? 'open']}`}
      style={{ width: FIT_WIDTH }}
    >
      {!failed && (
        <img
          key={imageUrl}
          src={imageUrl}
          alt={revealAll ? name : ''}
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => setBroken(true)}
          className="absolute inset-0 h-full w-full object-cover object-[50%_15%]"
        />
      )}

      {/* At the reveal the tiles still covered lift off in a cascade rather
          than vanishing — the unveiling the whole round was a bid on. The
          picture and its name are already there underneath. */}
      {revealAll && !failed && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid"
          style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)`, gridTemplateRows: `repeat(${ROWS}, 1fr)` }}
        >
          {Array.from({ length: TILES }, (_, i) => (
            open.has(i) ? <span key={i} /> : ghost(i, 150 + i * CASCADE_MS)
          ))}
        </div>
      )}

      {!revealAll && (
        <div
          className="absolute inset-0 grid"
          style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)`, gridTemplateRows: `repeat(${ROWS}, 1fr)` }}
        >
          {Array.from({ length: TILES }, (_, i) => {
            if (open.has(i)) return lifting.includes(i) ? ghost(i) : <span key={i} aria-hidden="true" />;
            return onPick && !failed ? (
              <button
                key={i}
                type="button"
                aria-label={`Uncover tile ${i + 1}`}
                onClick={() => onPick(i)}
                className={`${look} focus-pop z-0 hover:bg-surface-2 focus-visible:z-10`}
              >
                {face(i)}
              </button>
            ) : (
              <span key={i} aria-hidden="true" className={look}>{face(i)}</span>
            );
          })}
        </div>
      )}

      {failed && (
        <figcaption className="absolute inset-x-3 bottom-3 rounded-pop border border-ink bg-surface p-3 text-center shadow-pop-sm">
          <p className="mb-2 text-sm font-bold text-fg-strong">This portrait didn&apos;t load.</p>
          {onSkip ? (
            <Button variant="neutral" size="sm" fullWidth onClick={onSkip}>Skip this character</Button>
          ) : (
            <p className="text-xs text-fg-helper">
              {revealAll ? name : 'Tiles are already uncovered, so this one can’t be skipped.'}
            </p>
          )}
        </figcaption>
      )}
    </figure>
  );
}
