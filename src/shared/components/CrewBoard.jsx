import { useEffect, useId, useState } from 'react';
import { flushCrewOutbox, readCrew, readCrews } from '../services/crew';
import { crewStandings } from '../utils/crew';
import { monthLabel, monthRange } from '../utils/months';
import { Banner, Button, Label, Modal, Select } from '../ui';
import StandingsList from './StandingsList';

/** What a crew is, in the one set of words the board and the room invite both use. */
export function CrewPitch({ className = '' }) {
  return (
    <p className={className}>
      A leaderboard for your friend group. Tonight’s scores end when the room closes. A crew keeps counting every game, on every device in it. You get a point for each player you finish above.
    </p>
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
            : read.rows.length ? <StandingsList rows={read.rows} me={me} />
              : <p className="text-fg-body">No games this month yet.</p>}
      </div>
      <Button variant="secondary" fullWidth onClick={onClose}>Close</Button>
    </Modal>
  );
}
