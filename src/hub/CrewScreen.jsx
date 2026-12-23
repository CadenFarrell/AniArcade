import { useCallback, useEffect, useId, useState } from 'react';
import {
  createCrew, flushCrewOutbox, joinCrew, leaveCrew, readCrew, readCrews, undoCrewLines,
} from '../shared/services/crew';
import {
  CREW_CODE_RE, CREW_NAME_MAX, cleanCrewCode, crewStandings, defaultCrewName, firstMonth, monthLabel,
  monthRange, shiftMonth, undoableGames,
} from '../shared/utils/crew';
import { buildCrewInviteUrl } from '../shared/utils/inviteLink';
import { profileIdFromName } from '../shared/utils/profileStats';
import {
  Badge, Banner, Button, Card, GhostButton, Icon, Input, Label, Modal, PlaceMark, Screen, Select,
} from '../shared/ui';

// The crew board (shared/utils/crew.js has the design): this device's crews,
// one shown at a time, ranked by points (a point for each player finished
// above), this month by default, with All time beside it. A full hub view,
// for the record page's reason: its own length, and its own chunk
// (hub/onDemand.js), since most visits never open it.
//
// Read once on open and on Refresh, never subscribed: a board changes when a
// game ends somewhere, and a live listener would hold a connection open for
// as long as the page sits there. The outbox is flushed first, so this
// device's own latest games are on the board it is about to read.
//
// Joining is always a press, never the link alone: from then on every game
// this device finishes posts there (crew.js), which a stranger's link must
// not be able to switch on. So an invite (`/?crew=CODE`) only fills the code.

function CrewStart({ profileName, invited, hasCrews, onDone, onCancel }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState(invited ?? '');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const base = useId();

  const run = (which, action) => async () => {
    setBusy(which);
    setError('');
    try {
      onDone(await action());
    } catch (e) {
      setError(e?.message || 'Something went wrong. Try again.');
      setBusy(null);
    }
  };
  const start = run('start', () => createCrew(name || defaultCrewName(profileName)));
  const join = run('join', () => joinCrew(code));
  const codeOk = CREW_CODE_RE.test(cleanCrewCode(code));

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="font-display text-3xl font-bold uppercase leading-none tracking-wide text-fg-strong">
          {hasCrews ? 'Add a crew' : 'Crew board'}
        </h1>
        <p className="mt-2 text-fg-body">
          One table for your friends, kept across every game and every device in the crew: a point
          for each player you finish above.
        </p>
      </header>

      {error && <Banner tone="danger">{error}</Banner>}

      {/* Join first when a link brought the code: that is what was asked for. */}
      <div className={`flex gap-5 ${invited ? 'flex-col' : 'flex-col-reverse'}`}>
        <Card title="Join a crew">
          <Label htmlFor={`${base}-code`}>Crew code</Label>
          <div className="flex gap-3">
            <Input
              id={`${base}-code`}
              type="text"
              value={code}
              onChange={(e) => setCode(cleanCrewCode(e.target.value))}
              onKeyDown={(e) => e.key === 'Enter' && codeOk && !busy && join()}
              placeholder="ABCDE"
              maxLength={5}
              autoCapitalize="characters"
              autoComplete="off"
              className="flex-1 text-center text-lg font-display font-extrabold tracking-widest"
            />
            <Button variant="secondary" size="lg" onClick={join} disabled={!!busy || !codeOk}>
              {busy === 'join' ? 'Joining…' : 'Join'}
            </Button>
          </div>
        </Card>

        <Card title="Start a crew">
          <Label htmlFor={`${base}-name`}>Crew name</Label>
          <Input
            id={`${base}-name`}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, CREW_NAME_MAX))}
            placeholder={defaultCrewName(profileName)}
            maxLength={CREW_NAME_MAX}
            autoComplete="off"
          />
          <Button variant="success" fullWidth className="mt-3" onClick={start} disabled={!!busy}>
            {busy === 'start' ? 'Starting…' : 'Start a crew'}
          </Button>
        </Card>
      </div>

      <p className="text-sm text-fg-helper">
        Every game this device finishes from then on counts, played here or online. Each friend
        joins on their own device, so their online games count too.
      </p>

      {onCancel && (
        <Button variant="secondary" onClick={onCancel} disabled={!!busy}>Back to the board</Button>
      )}
    </div>
  );
}

// The lobby's ShareInvite, for a crew: the phone's share sheet where there is
// one, the clipboard everywhere else.
function ShareCrew({ code }) {
  const [note, setNote] = useState('');
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const canCopy = typeof navigator !== 'undefined' && !!navigator.clipboard?.writeText;
  if (!canShare && !canCopy) return null;

  const share = async () => {
    const url = buildCrewInviteUrl(window.location.href, code);
    if (canShare) {
      try {
        await navigator.share({ title: 'Join my AniArcade crew', text: `Crew ${code}`, url });
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNote('Link copied');
    } catch {
      setNote('Could not copy. Share the code instead.');
    }
  };

  return (
    <span className="flex flex-col items-start gap-1">
      <Button variant="secondary" size="sm" onClick={share}>
        <Icon name="link" /> Share invite
      </Button>
      <span role="status" className="min-h-4 text-xs font-bold">{note}</span>
    </span>
  );
}

// "This month" or "All time", as two pressed-or-not buttons: a choice of view,
// not a setting, so no radio group to arrow through.
function PeriodToggle({ allTime, onChange }) {
  const option = (on, label, value) => (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(value)}
      className={`focus-pop flex-1 border-2 border-ink px-3 py-2 font-display text-sm font-bold uppercase tracking-wide
        ${on ? 'bg-ink text-paper' : 'bg-surface text-fg-strong hover:bg-surface-2'}`}
    >
      {label}
    </button>
  );
  return (
    <div className="flex">
      {option(!allTime, 'By month', false)}
      {option(allTime, 'All time', true)}
    </div>
  );
}

function Standings({ rows, me }) {
  return (
    <ol>
      {rows.map((row) => (
        <li key={row.id} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
          <span className="w-8 shrink-0 text-center text-lg"><PlaceMark place={row.position} /></span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate font-display font-bold uppercase tracking-wide text-fg-strong">{row.name}</span>
              {row.id === me && <Badge tone="pink">You</Badge>}
            </span>
            <span className="block text-sm text-fg-helper">
              {row.played} {row.played === 1 ? 'game' : 'games'} · {row.wins} {row.wins === 1 ? 'win' : 'wins'}
            </span>
          </span>
          <span className="shrink-0 font-display text-2xl font-bold tabular-nums text-pop-amber">
            {row.total}
            <span className="ml-1 text-sm text-fg-helper">{row.total === 1 ? 'pt' : 'pts'}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

const timeLabel = (at) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

// What this device posted here in the last hour, each game with an Undo: for
// the mistake noticed after its results screen was left. Drawn only when there
// is one, so on most visits the board is just the board. Undo takes the game
// off THIS crew; the one on final results takes it off every crew.
function RecentPosts({ recent, games, busy, onUndo }) {
  return (
    <Card title="Posted from this device in the last hour" padding="sm">
      <ul>
        {recent.map((g) => {
          const title = games.find((x) => x.id === g.game)?.title ?? g.game;
          return (
            <li key={g.keys[0]} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
              <span className="min-w-0 flex-1">
                <span className="block font-display font-bold uppercase leading-tight tracking-wide text-fg-strong">
                  {title}
                </span>
                <span className="block truncate text-sm text-fg-helper">
                  {timeLabel(g.at)} · {g.names.join(', ')}
                </span>
              </span>
              <GhostButton
                className="shrink-0 text-sm"
                aria-label={`Undo ${title}, ${timeLabel(g.at)}`}
                onClick={() => onUndo(g, title)}
                disabled={busy != null}
              >
                {busy === g.keys[0] ? 'Undoing…' : 'Undo'}
              </GhostButton>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function CrewBoard({ crew, me, games, onLeft, onAdd }) {
  // `recent` is worked out when the board is read, not in render: it depends
  // on the clock, and a board left open past the hour finds out from the
  // server's refusal, which says so.
  const [state, setState] = useState({ status: 'loading', crew: null, recent: [] });
  const [undoing, setUndoing] = useState(null);
  const [undoNote, setUndoNote] = useState({ tone: null, text: '' });
  const [allTime, setAllTime] = useState(false);
  // The month it is, fixed at open: a board left up across midnight on the
  // 31st keeps its stepper's end where it was, which a Refresh does not move.
  const [thisMonth] = useState(() => monthRange(Date.now()).from);
  const [month, setMonth] = useState(thisMonth);
  const [leaving, setLeaving] = useState(false);

  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }));
    try {
      await flushCrewOutbox();
      const read = await readCrew(crew.code);
      setState({ status: 'ready', crew: read, recent: undoableGames(read.lines, read.uid, Date.now()) });
    } catch {
      setState((s) => ({ ...s, status: 'error' }));
    }
  }, [crew.code]);

  const undo = async (g, title) => {
    setUndoing(g.keys[0]);
    setUndoNote({ tone: null, text: '' });
    try {
      await undoCrewLines(g.keys.map((key) => ({ code: crew.code, key })));
      setUndoNote({ tone: 'done', text: `${title} is off the board.` });
    } catch (e) {
      setUndoNote({ tone: 'error', text: e.message });
    }
    // Read again either way: a refusal means the list was out of date.
    await load();
    setUndoing(null);
  };
  // Fetches on open: the state it sets is the network's answer, never derived.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const lines = state.crew?.lines ?? [];
  const earliest = Math.min(firstMonth(lines) ?? thisMonth, thisMonth);
  const range = allTime ? {} : monthRange(month);
  const rows = crewStandings(lines, range);
  const name = state.crew?.name ?? crew.name;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <span className="min-w-0">
          <h1 className="font-display text-3xl font-bold uppercase leading-none tracking-wide text-fg-strong">
            {name}
          </h1>
          <span className="mt-1 block text-fg-body">
            Code <Badge tone="lime" className="ml-1 text-base tracking-widest">{crew.code}</Badge>
          </span>
        </span>
        <ShareCrew code={crew.code} />
      </header>

      <PeriodToggle allTime={allTime} onChange={setAllTime} />

      {!allTime && (
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="secondary"
            size="sm"
            aria-label="Previous month"
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
            disabled={month <= earliest}
          >
            <Icon name="chevron" className="rotate-180" />
          </Button>
          <h2 aria-live="polite" className="font-display text-xl font-bold uppercase tracking-wide text-fg-strong">
            {monthLabel(month)}
          </h2>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Next month"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
            disabled={month >= thisMonth}
          >
            <Icon name="chevron" />
          </Button>
        </div>
      )}

      {state.status === 'error' && (
        <Banner tone="danger">Couldn’t load the board. Check your connection and refresh.</Banner>
      )}

      <Card>
        {state.status === 'loading' && !state.crew ? (
          <p className="text-sm text-fg-body">Loading the board…</p>
        ) : rows.length ? (
          <Standings rows={rows} me={me} />
        ) : (
          <p className="text-sm text-fg-body">
            {allTime ? 'No games yet.' : 'No games this month yet.'} Finish one on any device in the
            crew and it lands here.
          </p>
        )}
      </Card>

      {state.recent.length > 0 && (
        <RecentPosts recent={state.recent} games={games} busy={undoing} onUndo={undo} />
      )}
      {/* Outside the card, which leaves with its last game. */}
      <p role="status" className={undoNote.text ? `text-sm font-bold ${undoNote.tone === 'error' ? 'text-pop-red' : 'text-fg-body'}` : 'sr-only'}>
        {undoNote.text}
      </p>

      <p className="text-sm text-fg-helper">
        A point for each player you finish above. Every game a crew device finishes counts, played
        on it or online.
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" size="sm" onClick={load} disabled={state.status === 'loading'}>
          <Icon name="refresh" /> {state.status === 'loading' ? 'Refreshing…' : 'Refresh'}
        </Button>
        {/* Down here with the board's other housekeeping, not over its
            header: a row of its own up top pushed the board down a whole
            button on a phone (seen 2026-12-10). */}
        <Button variant="secondary" size="sm" onClick={onAdd}>Add a crew</Button>
        {/* Quiet and short, at the row's far end: done once, away from the
            buttons used every visit. As a third block labelled "Leave crew" it
            wrapped onto a line of its own on a 390px phone (2026-12-10). The
            dialog it opens names the crew. */}
        <GhostButton className="ml-auto" aria-label={`Leave ${name}`} onClick={() => setLeaving(true)}>
          Leave
        </GhostButton>
      </div>

      {leaving && (
        <Modal onClose={() => setLeaving(false)} width="sm">
          <h2 className="mb-2 font-display text-2xl font-bold uppercase text-fg-strong">Leave {name}?</h2>
          <p className="mb-5 text-fg-body">
            This device stops posting its games there. The games already on the board stay. You can
            join again with the code.
          </p>
          <div className="flex flex-col gap-3">
            <Button variant="danger" fullWidth onClick={async () => { await leaveCrew(crew.code); onLeft(); }}>
              Leave crew
            </Button>
            <Button variant="secondary" fullWidth onClick={() => setLeaving(false)}>Stay</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function CrewScreen({ profileName = '', invited = null, games = [], onBack, backLabel = '← Hub' }) {
  const [crews, setCrews] = useState(readCrews);
  const known = (code) => crews.some((c) => c.code === code);
  const [code, setCode] = useState(() => (invited && known(invited) ? invited : crews[0]?.code ?? null));
  // An invite to a crew this device is not in opens the join form with it filled.
  const [adding, setAdding] = useState(() => !crews.length || (invited != null && !known(invited)));
  const crew = crews.find((c) => c.code === code) ?? null;
  const switchId = useId();

  const joined = (c) => {
    setCrews(readCrews());
    setCode(c.code);
    setAdding(false);
  };
  const left = () => {
    const rest = readCrews();
    setCrews(rest);
    setCode(rest[0]?.code ?? null);
    setAdding(!rest.length);
  };

  return (
    <Screen width="md" onBack={onBack} backLabel={backLabel}>
      {adding || !crew ? (
        <CrewStart
          profileName={profileName}
          invited={invited && !known(invited) ? invited : null}
          hasCrews={crews.length > 0}
          onDone={joined}
          onCancel={crews.length ? () => setAdding(false) : null}
        />
      ) : (
        <>
          {crews.length > 1 && (
            <div className="mb-5">
              <Label htmlFor={switchId}>Crew</Label>
              <Select id={switchId} value={code} onChange={(e) => setCode(e.target.value)}>
                {crews.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </Select>
            </div>
          )}
          <CrewBoard
            key={crew.code}
            crew={crew}
            me={profileName ? profileIdFromName(profileName) : null}
            games={games}
            onLeft={left}
            onAdd={() => setAdding(true)}
          />
        </>
      )}
    </Screen>
  );
}
