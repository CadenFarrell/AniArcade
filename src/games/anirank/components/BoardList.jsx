import { useState } from 'react';
import { READER_BONUS } from '../rules';
import { railTone } from '../utils/rail';
import { averageLine } from '../copy';
import { Badge, Button, Card, Icon, PlaceMark } from '../../../shared/ui';

// Every player's board from one round, each opening on a press: under a round's
// results (with places and points) and again on the final scores, where the last
// round's boards used to be gone for good.
//
// "See board" is a full-width button. It was a small grey text link under the
// numbers, and a playtest could not find it (2026-12-26).
//
// The board is drawn as a slopegraph: the player's ranking down the left, the
// real ranking down the right, one line per card between them. That is not a
// decoration, it is the score — two lines cross exactly when those two cards are
// the wrong way round, which is precisely what scoreBoard's Kendall tau counts.
// So the number of crossings IS the number of points lost, and the picture needs
// no key to read: parallel lines mean you nailed it, a knot means you didn't.
//
// Every earlier attempt failed by encoding the answer as a NUMBER inside a cell
// whose POSITION meant something else — a card's true rank printed in the slot
// you put it in, so "1 next to 6" looked like a claim that ranks 1 and 6 are
// neighbours. Two coordinate systems in one square. The slopegraph gives each
// its own column and joins them with a line, so there is nothing left to decode.
//
// `result` is utils/roundResult.js's. `totals` draws places and points, which
// only the round's own screen has: the final screen's standings already did.
export default function BoardList({
  title, players, result, totals = false, roundScores = null, departedIds = [], className = '',
}) {
  const { axis, scored, details, size, readers, guesses, scores, isSubject } = result;
  // One at a time: two open diagrams is twenty rows, which is the scrolling the
  // small tangle exists to avoid.
  const [openId, setOpenId] = useState(null);

  return (
    <Card title={title} padding="lg" className={className}>
      {/* It turns the picture into the arithmetic: crossings are not a metaphor
          for mistakes, they are individually the points that were lost. */}
      {scored && (
        <p className="-mt-1 mb-4 text-sm leading-snug text-fg-subtle">
          Each line goes from where you put a card to where it belonged.
          Lines that <strong className="font-bold text-fg-body">cross</strong> are the
          pairs you had the wrong way round. Each one cost you a point. On an opened board,{' '}
          <Icon name="check" className="text-fg-body" /> means a card is in its
          right slot and <strong className="font-bold text-fg-body">×2</strong> means two
          others ended up on the wrong side of it. A card can have both.
        </p>
      )}

      {players.map((p) => {
        const gone = departedIds.includes(p.id);
        const subj = isSubject(p.id);
        const detail = details[p.id];
        const judged = scored && !subj;
        const open = openId === p.id;
        const delta = roundScores?.[p.id];
        return (
          <div key={p.id} className={`mb-6 last:mb-0 ${gone ? 'opacity-40' : ''}`}>
            <div className="mb-2 flex items-center gap-2">
              {totals && (
                <span className="font-display text-lg font-black text-fg-body">
                  <PlaceMark place={p.position} />
                </span>
              )}
              <span className="min-w-0 flex-1 truncate font-display text-lg font-extrabold text-fg-strong">
                {p.name}{gone && ' · left'}
              </span>
              {subj && <Badge tone="purple">Subject</Badge>}
              {detail.perfect && <Badge tone="lime">Perfect!</Badge>}
              {readers.includes(p.id) && <Badge tone="purple">Best reader +{READER_BONUS}</Badge>}
              {/* The amber badge is the running total and says nothing about the
                  round just played. */}
              {totals && delta != null && <Badge tone="lime">+{delta}</Badge>}
              {totals && <Badge tone="amber">{p.total} pts</Badge>}
            </div>

            {/* Collapsed, a player is still the same picture, small and without
                labels, so there is no second visual language to learn. Kept
                narrow and squarish: ten lines over 600px lie almost flat and
                read as a barcode, where over 110px they read as a knot. */}
            <div className="flex items-center gap-3">
              {judged && (
                <Tangle slots={detail.slots} size={size} className="h-16 w-28 flex-shrink-0" />
              )}
              {/* Said on the row too: a score you did not earn by guessing
                  looks like a bug otherwise. */}
              {subj && scored && guesses.length > 0 && (
                <p className="text-sm text-fg-helper">{averageLine(guesses, scores[p.id])}</p>
              )}
              {judged && (
                <p className="min-w-0 flex-1 text-sm text-fg-helper">
                  <strong className="font-bold text-fg-strong">
                    {detail.concordant} of {detail.comparisons}
                  </strong>{' '}
                  comparisons right · {detail.inversions} crossed
                </p>
              )}
            </div>

            <Button
              variant="secondary"
              size="md"
              fullWidth
              className="mt-2"
              onClick={() => setOpenId(open ? null : p.id)}
              aria-expanded={open}
              aria-label={`${open ? 'Hide' : 'See'} board for ${p.name}`}
            >
              {open ? 'Hide board' : 'See board'}
            </Button>

            {open && (
              <BoardDiagram detail={detail} axis={axis} size={size} judged={judged} />
            )}
          </div>
        );
      })}
    </Card>
  );
}

// How much blame a card carries before its line goes from amber to red. Two is
// about the point at which a card stops looking like a near miss on a board of
// ten and starts looking like a guess.
const NEAR = 2;

// Per-card blame, not slot distance. A card three slots from home has zero
// conflicts if everything it passed was tied with it, and the old drift-based
// colouring called that a mistake.
const blameHex = (conflicts) => (
  conflicts === 0 ? 'var(--color-pop-lime)'
    : conflicts <= NEAR ? 'var(--color-pop-amber)' : 'var(--color-pop-red)'
);
const blameTone = (conflicts) => (
  conflicts === 0 ? 'border-pop-lime bg-pop-lime/20 text-pop-lime'
    : conflicts <= NEAR ? 'border-pop-amber bg-pop-amber/20 text-pop-amber'
      : 'border-pop-red bg-pop-red/20 text-pop-red'
);

// The diagram's row geometry, in px, kept next to the classes that produce it:
// `h-10` rows in a `gap-1.5` column. The lines have to land on row centres, so
// this is the one place a Tailwind value is also needed as a number — change one
// and change the other.
const ROW_H = 40;
const ROW_GAP = 6;

// The lines themselves, shared by the small summary and the full diagram.
//
// viewBox 0-100 on both axes with preserveAspectRatio="none" so the drawing
// stretches to whatever box it is given: the summary is short and wide, the
// diagram is exactly as tall as its rows. Stretching does not disturb the one
// property that matters — two lines cross iff those cards are inverted — because
// crossings survive any monotonic scaling of either axis. non-scaling-stroke
// keeps the strokes an even weight through that stretch.
//
// `rows` switches the vertical mapping. Beside a real column the centres have to
// account for the gaps between rows, or the lines drift several pixels off the
// rows they point at by the bottom of the board; the summary band has no rows to
// line up with, so it spaces them evenly.
//
// No `w-full` here on purpose: the caller sets the width, and a base width class
// would silently fight the one passed in — two Tailwind classes setting the same
// property are resolved by stylesheet order, not by call order.
function Tangle({ slots, size, rows = false, className = '' }) {
  const n = Math.max(size, 1);
  const total = rows ? n * ROW_H + (n - 1) * ROW_GAP : n;
  const mid = (i) => ((rows ? i * (ROW_H + ROW_GAP) + ROW_H / 2 : i + 0.5) / total) * 100;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={className}
    >
      {slots.map((slot, i) => (
        slot.item && slot.trueSlot != null && (
          <line
            key={i}
            x1="0"
            y1={mid(i)}
            x2="100"
            y2={mid(slot.trueSlot - 1)}
            stroke={blameHex(slot.conflicts)}
            strokeWidth="2"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        )
      ))}
    </svg>
  );
}

// One player's board in full: their ranking on the left, the real ranking on the
// right, the lines between them in the middle.
//
// The right-hand column is numbers only, deliberately. The titled answer key is
// already its own card above, and two columns of anime titles cannot both be
// legible in the ~300px a 390px phone leaves inside a Card — so the left column
// keeps the titles and the right keeps the ranking.
function BoardDiagram({ detail, axis, size, judged }) {
  // Fixed row height, because the SVG maps row centres by proportion: if a row
  // grew (a wrapped title) the lines would land between rows instead of on them.
  const row = 'h-10 flex items-center';
  return (
    <div className="mt-3">
      {/* Both axis words sit beside the REAL ORDER column, top and bottom. They
          describe the answer key, not the player's board, and putting one at
          each far corner made them read as a caption for whichever column they
          happened to be nearest. */}
      <div className="mb-1.5 flex items-baseline justify-between gap-2 font-display text-xs
        font-black text-fg-disabled">
        <span className="truncate">YOUR ORDER</span>
        {judged && <span className="flex-shrink-0">▲ #1 {axis.topLabel}</span>}
      </div>

      {/* Tight gaps and a narrow gutter, because every pixel here comes out of
          the title column — which is down to ~140px on a 390px phone. */}
      <div className="flex items-stretch gap-1.5">
        <ol className="flex min-w-0 flex-1 flex-col gap-1.5">
          {detail.slots.map((slot, i) => (
            <li key={i} className={`${row} gap-2`}>
              <span
                aria-hidden="true"
                className={`h-full w-1.5 flex-shrink-0 rounded-full ${railTone(i, size)}`}
              />
              <div className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-pop-sm border-2
                px-2.5 ${row}
                ${slot.item && judged
                  ? blameTone(slot.conflicts)
                  : 'border-line-strong bg-surface-2 text-fg-strong'}`}
              >
                <span className="grid h-6 w-6 flex-shrink-0 place-items-center rounded-pop-sm
                  bg-wash-strong font-display text-xs font-black">
                  {i + 1}
                </span>
                <span className={`min-w-0 flex-1 truncate font-display text-sm font-extrabold
                  ${slot.item ? 'text-fg-strong' : 'text-fg-subtle'}`}
                >
                  {slot.item?.title ?? '—'}
                </span>
                {/* Placement and blame, stated separately, because the row's tint
                    answers "how tangled is this card" while the eye reads it as
                    "did I put this in the right place" — and those genuinely
                    differ. A card can sit in its correct slot and still be inside
                    somebody else's mistake: an inversion is a fact about TWO
                    cards, so both ends carry it and neither can be called
                    innocent. Charlotte landed at #6 where it belonged, with one
                    older show above it and one newer below, and went amber. Left
                    unlabelled that reads as a wrong answer. */}
                {slot.item && judged && (
                  <span className="flex flex-shrink-0 items-center gap-1.5 font-display text-xs
                    font-black">
                    {slot.inPlace && <Icon name="check" label="Sitting in its right slot" />}
                    {slot.conflicts > 0 && (
                      <span title={`On the wrong side of ${slot.conflicts} other`}>
                        ×{slot.conflicts}
                      </span>
                    )}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>

        {judged && (
          <>
            <Tangle slots={detail.slots} size={size} rows className="w-11 flex-shrink-0" />
            <ol className="flex flex-shrink-0 flex-col gap-1.5">
              {Array.from({ length: size }, (_, i) => (
                <li key={i} className={row}>
                  <span className="grid h-8 w-8 place-items-center rounded-pop-sm bg-wash
                    font-display text-sm font-black text-fg-body">
                    {i + 1}
                  </span>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>

      {judged && (
        <div className="mt-1.5 flex items-baseline justify-end font-display text-xs font-black
          text-fg-disabled">
          <span className="flex-shrink-0">▼ #{size} {axis.bottomLabel}</span>
        </div>
      )}

      {/* The list is the accessible copy of the drawing: the SVG is aria-hidden,
          so every card states in words where it went and what it cost. */}
      {judged && (
        <ul className="sr-only">
          {detail.slots.filter((s) => s.item).map((slot, i) => (
            <li key={i}>
              {slot.item.title}: you placed it {slot.slot + 1}, it belonged at {slot.trueSlot}.
              {slot.conflicts === 0
                ? ' Not the wrong way round against anything.'
                : ` The wrong way round against ${slot.conflicts} other ${
                  slot.conflicts === 1 ? 'show' : 'shows'}.`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
