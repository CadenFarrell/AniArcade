import { useId, useRef, useState } from 'react';
import Portrait from '../shared/components/Portrait';
import { readAchievements } from '../shared/hooks/useAchievements';
import { readHistory } from '../shared/hooks/useRecordResult';
import { seedFromHistory } from '../shared/utils/achievements';
import { formatPoints } from '../shared/utils/deadline';
import { recordDetail } from '../shared/utils/history';
import { portraitFor } from '../shared/utils/portrait';
import { splitTitle } from '../shared/utils/splitTitle';
import { Button, Card, Screen, useShowMore } from '../shared/ui';
import { accentBg } from '../shared/ui/accents';
import { RecordCollection, RecordMilestones } from './RecordAchievements';
import RecordLine from './RecordLine';

// How many log lines show before "Show more", and how many each press adds. A
// full record is 200 lines (history.js's MAX_PER_PROFILE); all at once is a
// page nobody scrolls to the end of.
const PAGE = 20;

// A number on a game card: one decimal at most, and no ".0". History keeps a
// speed bonus unrounded (12.86012), so it is rounded here, before formatPoints,
// which would print 1.98 as "2.0".
const tidy = (n) => formatPoints(Math.round(n * 10) / 10);

// The record's four tabs. One long page was the header, the game cards, ~25
// milestones, fourteen award bars, head-to-head and the log, about eight phone
// screens before the log; a tab each keeps every part and loses the scroll.
const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'awards', label: 'Awards' },
  { id: 'history', label: 'History' },
];

// One profile's whole play record: totals and streaks, a card per game, who
// they play with and how that goes, its achievements and awards, and every game
// logged. A full hub view rather than a dialog, for ListManager's reason — it
// is a page of its own length. Opened from the top bar's trophy (the main
// profile) and from any row of the profile picker, since every profile seated
// on this device is recorded.
//
// Read once per mount: nothing records while the hub is on screen, so there is
// nothing to keep fresh.
export default function RecordScreen({ profile, games, onBack, backLabel }) {
  const [history] = useState(readHistory);
  // A profile that has not finished a game since achievements shipped has no
  // record yet: it is seeded the same way the first write will seed it, just
  // not stored — reading a page writes nothing.
  const [achieved] = useState(() => readAchievements()[profile.id]
    ?? seedFromHistory(history[profile.id] ?? [], profile.name, games.filter((g) => g.available)));
  const [shown, setShown] = useState(PAGE);
  const [tab, setTab] = useState('overview');
  const base = useId();
  const record = recordDetail(history[profile.id] ?? [], games.map((g) => g.id));
  // Head to head lists everyone this profile has played; the five most
  // played-with show until "Show all".
  const rivals = useShowMore(record.rivals.length, 5, { noun: 'friends' });
  const gameOf = (id) => games.find((g) => g.id === id);
  // The header's totals are LIFETIME, from the achievements' counters: history
  // keeps a profile's newest 200 games, so its own count stops at 200.
  const played = Math.max(achieved.stats.played, record.played);
  const won = Math.max(achieved.stats.won, record.won);
  const rate = played ? Math.round((won / played) * 100) : 0;
  const noGames = (
    <Card>
      <p className="text-sm text-fg-body">No games yet. Finish one and it shows up here.</p>
    </Card>
  );

  // Panels are `hidden`, never unmounted, so "Show more" and the open folds
  // keep their place when you switch tabs and come back.
  const panel = (id, children) => (
    <div
      role="tabpanel"
      id={`${base}-panel-${id}`}
      aria-labelledby={`${base}-tab-${id}`}
      hidden={tab !== id}
      tabIndex={0}
      className="focus-pop flex flex-col gap-5"
    >
      {children}
    </div>
  );

  return (
    <Screen width="md" onBack={onBack} backLabel={backLabel}>
      <header className="mb-5 flex items-center gap-4">
        <span className="relative isolate h-20 w-20 shrink-0 overflow-hidden rounded-pop border border-ink bg-surface-2">
          <Portrait portrait={portraitFor(profile)} name={profile.name} initialClass="text-3xl" />
        </span>
        <span className="min-w-0">
          <h1 className="truncate font-display text-3xl font-bold leading-none text-fg-strong">
            {profile.name}
          </h1>
          <span className="mt-1 block font-display text-lg font-bold text-fg-body">
            {played} {played === 1 ? 'game' : 'games'}
            <span className="text-fg-subtle"> · </span>
            <span className="text-pop-amber">{won} {won === 1 ? 'win' : 'wins'}</span>
            {played > 0 && <span className="text-fg-subtle"> · {rate}%</span>}
          </span>
        </span>
      </header>

      <TabBar tab={tab} onTab={setTab} base={base} />

      {panel('overview', !record.played ? noGames : (
        <>
          {record.streak.best > 1 && (
            <p className="text-sm text-fg-body">
              {record.streak.current > 1
                ? <>On a <span className="font-bold text-fg-strong">{record.streak.current}-game</span> winning streak. </>
                : null}
              Best streak: <span className="font-bold text-fg-strong">{record.streak.best} wins</span> in a row.
            </p>
          )}

          {/* A card per game in that game's ink, menu order: the tiles' title-bar
              colours, so the cards sort the way the board does. */}
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {record.games.map((g) => {
              const game = gameOf(g.id);
              const title = splitTitle(game.title);
              return (
                <li key={g.id} className={`rounded-pop border border-ink p-3 text-paper ${accentBg(game.accent)}`}>
                  <h2 className="font-display leading-none">
                    <span className="sr-only">{game.title}</span>
                    <span aria-hidden="true">
                      <span className="block text-[0.65rem] font-bold">{title.prefix}</span>
                      <span className="block text-xl font-bold">{title.word}</span>
                    </span>
                  </h2>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-2 text-sm tabular-nums">
                    <dt>Won</dt>
                    <dd className="font-bold">{g.won} of {g.played}</dd>
                    {g.avgPlace != null && (
                      <>
                        <dt>Avg place</dt>
                        <dd className="font-bold">{tidy(g.avgPlace)}</dd>
                      </>
                    )}
                    {g.bestScore != null && (
                      <>
                        <dt>Top score</dt>
                        <dd className="font-bold">{tidy(g.bestScore)}</dd>
                      </>
                    )}
                  </dl>
                </li>
              );
            })}
          </ul>

          {record.rivals.length > 0 && (
            <Card title="Head to head">
              {/* FriendScore's numbers differ for the same person: it matches by
                  device and adds up only the saved online games. */}
              <p className="mb-2 text-sm text-fg-helper">
                Recent games on this device, local and online, matched by name.
                Scores on the Friends page count online games only.
              </p>
              <ul>
                {record.rivals.map((r, n) => (
                  <li key={r.key} hidden={rivals.isHidden(n)} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display font-bold text-fg-strong">
                        {r.name}
                      </span>
                      <span className="block text-sm text-fg-helper">
                        {r.together} {r.together === 1 ? 'game' : 'games'} together
                        {r.tied > 0 && ` · ${r.tied} tied`}
                      </span>
                    </span>
                    {r.you + r.them > 0 && (
                      <span className="shrink-0 font-display text-lg font-bold tabular-nums text-fg-strong">
                        <span className="sr-only">{`You ${r.you}, ${r.name} ${r.them}`}</span>
                        <span aria-hidden="true">
                          You <span className={r.you > r.them ? 'text-pop-amber' : ''}>{r.you}</span>
                          <span className="text-fg-subtle"> – </span>
                          {r.them}
                        </span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {rivals.toggle}
            </Card>
          )}
        </>
      ))}

      {panel('achievements', <RecordMilestones rec={achieved} games={games} />)}
      {panel('awards', <RecordCollection rec={achieved} games={games} />)}

      {panel('history', !record.played ? noGames : (
        <Card title="Every game">
          <ol>
            {record.log.slice(0, shown).map((e) => <RecordLine key={`${e.at}:${e.game}`} entry={e} games={games} />)}
          </ol>
          {record.log.length > shown && (
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => setShown((n) => n + PAGE)}>
              Show more
            </Button>
          )}
        </Card>
      ))}
    </Screen>
  );
}

// The WAI-ARIA tabs pattern: one tab in the Tab order (roving tabIndex),
// arrows and Home/End move between them and select as they go. Ink on paper —
// the selected tab is the one solid fill, the rest outlined — so the choice
// reads by fill and by `aria-selected`, never by a colour.
function TabBar({ tab, onTab, base }) {
  const refs = useRef([]);
  const at = TABS.findIndex((t) => t.id === tab);
  const onKeyDown = (e) => {
    const n = TABS.length;
    const to = { ArrowRight: (at + 1) % n, ArrowLeft: (at - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    onTab(TABS[to].id);
    refs.current[to]?.focus();
  };
  return (
    <div role="tablist" aria-label="Your record" className="mb-5 grid grid-cols-4 rounded-pop border border-ink">
      {TABS.map((t, i) => {
        const on = t.id === tab;
        return (
          <button
            key={t.id}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="tab"
            id={`${base}-tab-${t.id}`}
            aria-selected={on}
            aria-controls={`${base}-panel-${t.id}`}
            tabIndex={on ? 0 : -1}
            onClick={() => onTab(t.id)}
            onKeyDown={onKeyDown}
            // Four across at 360px leaves ~71px a tab: "ACHIEVEMENTS" in display type
            // at 0.7rem is ~67px with no tracking, so the tracking and padding
            // only come back from `sm`.
            className={`focus-pop min-h-11 px-0.5 py-2 font-display text-[0.7rem] font-bold leading-tight
              sm:px-1 sm:text-sm ${i > 0 ? 'border-l border-ink' : ''} ${
              on ? 'bg-ink text-paper' : 'text-fg-body'
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
