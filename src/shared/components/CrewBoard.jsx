import { useEffect, useId, useState } from 'react';
import { flushCrewOutbox, readCrew, readCrews } from '../services/crew';
import { crewStandings } from '../utils/crew';
import { monthLabel, monthRange } from '../utils/months';
import { Badge, Banner, Button, Label, Modal, PlaceMark, Select } from '../ui';

/** What a crew is, in the one set of words the board and the room invite both use. */
export function CrewPitch({ className = '' }) {
  return (
    <p className={className}>
      A leaderboard for your friend group. Tonight’s scores end when the room closes. A crew keeps counting every game, on every device in it. You get a point for each player you finish above.
    </p>
  );
}

/** A crew's rows, best first (utils/crew.js's crewStandings). `me` is a folded name, or null. */
export function CrewStandings({ rows, me }) {
  return (
    <ol>
      {rows.map((row) => (
        <li key={row.id} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
          <span className="w-8 shrink-0 text-center text-lg"><PlaceMark place={row.position} /></span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate font-display font-bold text-fg-strong">{row.name}</span>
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

/**
 * This month's board over a final results screen, to read and close. A dialog
 * and not the hub's CrewScreen, because going there would leave the room. The
 * outbox is flushed first, so the game just finished is on it; read once, like
 * the full board, which has the other months, the invite and Undo.
 */
export function CrewBoardModal({ me = null, onClose }) {
  const [crews] = useState(readCrews);
  const [code, setCode] = useState(crews[0]?.code ?? null);
  // Keyed by code, so switching crews never shows one crew's rows under another's name.
  const [read, setRead] = useState({ code: null, rows: null });
  const [month] = useState(() => monthRange(Date.now()));
  const headingId = useId();
  const switchId = useId();

  useEffect(() => {
    if (!code) return undefined;
    let live = true;
    flushCrewOutbox()
      .then(() => readCrew(code))
      .then((crew) => { if (live) setRead({ code, rows: crewStandings(crew.lines, month) }); })
      .catch(() => { if (live) setRead({ code, rows: null }); });
    return () => { live = false; };
  }, [code, month]);

  const crew = crews.find((c) => c.code === code);
  const loading = read.code !== code;
  return (
    <Modal onClose={onClose} width="sm" labelledBy={headingId}>
      <h2 id={headingId} className="font-display text-2xl font-bold text-fg-strong [overflow-wrap:anywhere]">
        {crew?.name ?? 'Crew board'}
      </h2>
      <p className="mb-4 text-fg-body">{monthLabel(month.from)}</p>
      {crews.length > 1 && (
        <div className="mb-4">
          <Label htmlFor={switchId}>Crew</Label>
          <Select id={switchId} value={code} onChange={(e) => setCode(e.target.value)}>
            {crews.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </Select>
        </div>
      )}
      <div className="mb-5">
        {loading ? <p className="text-fg-body">Loading the board…</p>
          : !read.rows ? <Banner tone="danger">Couldn’t load the board. Check your connection and try again.</Banner>
            : read.rows.length ? <CrewStandings rows={read.rows} me={me} />
              : <p className="text-fg-body">No games this month yet.</p>}
      </div>
      <Button variant="secondary" fullWidth onClick={onClose}>Close</Button>
    </Modal>
  );
}
