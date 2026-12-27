import { useId, useState } from 'react';
import { achievementView } from '../shared/utils/achievements';
import { whenLabel } from '../shared/utils/history';
import { splitTitle } from '../shared/utils/splitTitle';
import { Button, Card, Icon } from '../shared/ui';
import { accentBg } from '../shared/ui/accents';

// What each award takes, from every game's awardMeanings.js. Eager, but only
// inside the record page's own lazy chunk: on the descriptor (which the hub
// loads at startup) 140 lines would have cost the startup budget. Titles are
// unique across the arcade (hub/awards.test.js), so one map serves every game.
const MEANINGS = Object.assign({}, ...Object.values(
  import.meta.glob('../games/*/awardMeanings.js', { eager: true, import: 'default' }),
));

// Each game's own "ace" milestone waits behind "Show all": the lifetime
// ladders and the arcade-wide ones come first, and fourteen aces at once
// buried the rest of the page.
const isAce = (row) => row.id.startsWith('ace-');

// The trophy page's two achievement cards (shared/utils/achievements.js), one
// per tab of RecordScreen: every milestone, unlocked or with its progress, and
// the award collection — every title each game's final card can give, earned
// ones with their count. Locked things are shown on purpose: they are what
// there is to go for.
//
// Locked reads quieter by ROLE (fg-helper text, an outline rather than a
// fill), never by opacity, which axe flags under 4.5:1 and which the styling
// rules forbid.
export function RecordMilestones({ rec, games }) {
  const view = achievementView(rec, games.filter((g) => g.available));
  const [all, setAll] = useState(false);
  const rows = all ? view.groups : view.groups.filter((row) => !isAce(row));
  return (
    <Card title="Achievements">
      <p className="mb-3 text-sm text-fg-body">
        <span className="font-bold text-fg-strong">{view.unlockedCount}</span> of {view.milestones.length} unlocked
      </p>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {rows.map((row) => (row.kind === 'ladder'
          ? <Ladder key={row.id} ladder={row} />
          : <Milestone key={row.id} m={row.m} />))}
      </ul>
      {view.groups.length > rows.length && (
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => setAll(true)}>
          Show all
        </Button>
      )}
    </Card>
  );
}

export function RecordCollection({ rec, games }) {
  const playable = games.filter((g) => g.available);
  const view = achievementView(rec, playable);
  const gameOf = (id) => games.find((g) => g.id === id);
  return (
    <Card title="Award collection">
      <p className="mb-3 text-sm text-fg-body">
        <span className="font-bold text-fg-strong">{view.collected}</span> of {view.totalAwards} collected.
        Tap an award to see how to get it.
      </p>
      <ul className="flex flex-col gap-3">
        {view.collection.map((g) => <GameAwards key={g.id} game={gameOf(g.id)} awards={g.awards} />)}
      </ul>
    </Card>
  );
}

// What a step asks, with how far along it is held at the right edge. The count
// never wraps: run into the sentence, "7 / 10" broke across two lines.
function Goal({ step, before }) {
  return (
    <span className="flex items-baseline justify-between gap-3">
      <span className="min-w-0 text-sm text-fg-helper">
        <span className="sr-only">{before}</span>
        {step.detail}
      </span>
      <span className="shrink-0 whitespace-nowrap text-xs text-fg-subtle tabular-nums">
        {step.n} / {step.of}
      </span>
    </span>
  );
}

// One ladder (games played, wins, streaks, people met, collector) as one row: a pip
// per step and what the next one asks (its name is in the fold), folded over every step with its date or
// progress. Seventeen steps as seventeen rows were most of the tab; folded,
// nothing is lost — `hidden` rather than unmounted, like GameAwards.
function Ladder({ ladder }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const { steps } = ladder;
  const done = steps.filter((m) => m.at != null).length;
  const next = steps.find((m) => m.at == null);
  return (
    <li className={done ? 'rounded-pop border border-ink' : 'border border-line-strong'}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={id}
        className="focus-pop flex w-full items-center gap-3 p-3 text-left"
      >
        <span
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center text-lg ${
            done ? 'bg-pop-amber text-paper' : 'bg-surface-2 text-fg-icon'
          }`}
        >
          <Icon name={done ? 'trophy' : 'lock'} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="font-display font-bold leading-tight text-fg-strong">
              {ladder.label}
            </span>
            <span className="shrink-0 text-xs text-fg-subtle tabular-nums">
              <span aria-hidden="true">{done} / {steps.length}</span>
              <span className="sr-only">, {done} of {steps.length} steps unlocked</span>
            </span>
          </span>
          <span aria-hidden="true" className="my-2 flex gap-1">
            {steps.map((m) => (
              <span
                key={m.id}
                className={`h-2 flex-1 ${m.at != null ? 'bg-pop-amber' : 'border border-line-strong bg-surface-2'}`}
              />
            ))}
          </span>
          {next
            ? <Goal step={next} before="Next: " />
            : <span className="block text-sm text-fg-helper">All unlocked</span>}
        </span>
        <Icon name="chevron" className={`shrink-0 text-fg-icon transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      <ul id={id} hidden={!open} className="flex flex-col gap-2 border-t border-line p-2">
        {steps.map((m) => <Milestone key={m.id} m={m} flat />)}
      </ul>
    </li>
  );
}

// One game's ten titles, folded behind its title bar. Open, fourteen games
// were ~4,300px on a phone (about 285px each at 375 wide, measured 2026-11-16).
// Closed, the bar still says the thing a glance wants, how many of the ten are
// earned. `hidden` rather than unmounted, so the titles stay in the page for
// the tests.
//
// A chip is a button: tapping it opens what the award takes under the chips
// (one at a time per game; tap again to close), locked ones too, since a
// locked title is a goal only if you can tell what it asks.
function GameAwards({ game, awards }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState(null);
  const id = useId();
  const title = splitTitle(game.title);
  const earned = awards.filter((a) => a.n > 0).length;
  const shown = awards.find((a) => a.title === picked);
  const toggle = (t) => setPicked((p) => (p === t ? null : t));
  return (
    <li className="rounded-pop border border-ink">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={id}
        className={`focus-pop flex min-h-11 w-full items-center gap-2 px-2 py-1 text-left font-display leading-none
          text-paper ${accentBg(game.accent)}`}
      >
        <Icon name="chevron" className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
        <span className="min-w-0 flex-1">
          <span className="sr-only">{game.title}</span>
          <span aria-hidden="true">
            <span className="text-[0.6rem] font-bold">{title.prefix}</span>
            <span className="text-base font-bold">{title.word}</span>
          </span>
        </span>
        <span className="shrink-0 text-sm font-bold tabular-nums">
          <span aria-hidden="true">{earned} / {awards.length}</span>
          <span className="sr-only">, {earned} of {awards.length} awards collected</span>
        </span>
      </button>
      <div id={id} hidden={!open} className="flex flex-col gap-2 p-2">
        <Chips label="Hall of fame" awards={awards.filter((a) => !a.roast)} picked={picked} panel={`${id}-means`} onPick={toggle} />
        <Chips label="Hall of shame" awards={awards.filter((a) => a.roast)} picked={picked} panel={`${id}-means`} onPick={toggle} />
        <div
          id={`${id}-means`}
          hidden={!shown}
          data-meaning
          className="border border-line-strong bg-surface-2 p-2 text-sm text-fg-body"
        >
          {shown && (
            <>
              <p>
                <span className="font-bold text-fg-strong">{shown.title}</span>
                {`: ${MEANINGS[shown.title] ?? 'Earned on the final card.'}`}
              </p>
              <p className="mt-0.5 text-xs text-fg-subtle tabular-nums">
                {shown.n > 0 ? `Earned ×${shown.n}` : 'Not earned yet'}
              </p>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

// `flat`: a step inside a ladder's fold, which carries the ladder's border.
function Milestone({ m, flat = false }) {
  const unlocked = m.at != null;
  const frame = flat ? '' : unlocked ? 'rounded-pop border border-ink' : 'border border-line-strong';
  return (
    <li className={`flex items-center gap-3 ${flat ? 'p-1' : 'p-3'} ${frame}`}>
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center ${flat ? 'h-7 w-7 text-sm' : 'h-10 w-10 text-lg'} ${
          unlocked ? 'bg-pop-amber text-paper' : 'bg-surface-2 text-fg-icon'
        }`}
      >
        <Icon name={unlocked ? 'trophy' : 'lock'} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block font-display font-bold leading-tight ${
          unlocked ? 'text-fg-strong' : 'text-fg-body'
        }`}
        >
          {m.title}
        </span>
        <span className="mt-1 block">
          {unlocked ? (
            <>
              <span className="block text-sm text-fg-helper">{m.detail}</span>
              <span className="mt-1 block text-xs text-fg-subtle tabular-nums">Unlocked {when(m.at)}</span>
            </>
          ) : <Goal step={m} before="Locked. " />}
        </span>
      </span>
    </li>
  );
}

// "Unlocked today", "Unlocked Monday", "Unlocked Nov 3".
function when(at) {
  const label = whenLabel(at);
  return label === 'Today' || label === 'Yesterday' ? label.toLowerCase() : label;
}

function Chips({ label, awards, picked, panel, onPick }) {
  return (
    <div>
      <span className="mb-1 block text-xs font-bold text-fg-helper">{label}</span>
      <ul className="flex flex-wrap gap-1.5">
        {awards.map((a) => (
          <li key={a.title}>
            <button
              type="button"
              onClick={() => onPick(a.title)}
              aria-expanded={picked === a.title}
              aria-controls={panel}
              className={`focus-pop min-h-8 px-2 py-0.5 text-left text-sm ${
                a.n > 0 ? 'rounded-pop border border-ink bg-ink font-bold text-paper' : 'border border-line-strong text-fg-helper'
              } ${picked === a.title ? 'outline-2 outline-offset-2 outline-focus' : ''}`}
            >
              {a.n > 0 ? (
                <>
                  {a.title}
                  <span className="tabular-nums"> ×{a.n}</span>
                  <span className="sr-only">{a.n === 1 ? ' (once)' : ` (${a.n} times)`}</span>
                </>
              ) : (
                <>
                  <Icon name="lock" className="mr-1 text-fg-icon" />
                  {a.title}
                  <span className="sr-only"> (not yet)</span>
                </>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
