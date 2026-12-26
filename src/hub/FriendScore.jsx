import { useEffect, useId, useState } from 'react';
import { readResults } from '../shared/services/results';
import { monthRange } from '../shared/utils/months';
import { headToHead } from '../shared/utils/results';
import { Banner, Button, Modal } from '../shared/ui';
import PeriodToggle from './PeriodToggle';

// You and one friend (settled with Caden 2026-12-26), from their name on the
// Friends page: the online games you both played, and who finished ahead more
// often. Worked out from THIS device's saved games alone, so it covers the ones
// from before you were friends. Read once for each view; all time only if asked.
export default function FriendScore({ friend, onClose }) {
  const [allTime, setAllTime] = useState(false);
  const [read, setRead] = useState({}); // { month, all }, each a head-to-head or 'error'
  const which = allTime ? 'all' : 'month';
  const score = read[which];
  const headingId = useId();

  useEffect(() => {
    if (score) return undefined;
    let live = true;
    const done = (value) => { if (live) setRead((r) => ({ ...r, [which]: value })); };
    readResults(which === 'all' ? null : monthRange(Date.now()))
      .then(({ uid, results }) => done(headToHead(results, uid, friend.uid)))
      .catch(() => done('error'));
    return () => { live = false; };
  }, [which, score, friend.uid]);

  const row = (label, n) => (
    <li className="flex items-center gap-3 border-b border-line py-2 last:border-0">
      <span className="min-w-0 flex-1 font-display font-bold text-fg-strong [overflow-wrap:anywhere]">{label}</span>
      <span className="shrink-0 font-display text-2xl font-bold tabular-nums text-pop-amber">{n}</span>
    </li>
  );

  return (
    <Modal onClose={onClose} width="sm" labelledBy={headingId}>
      <h2 id={headingId} className="mb-4 font-display text-2xl font-bold text-fg-strong [overflow-wrap:anywhere]">
        You and {friend.name}
      </h2>
      <PeriodToggle allTime={allTime} onChange={setAllTime} monthly="This month" />
      <div className="mt-4 mb-4">
        {!score && <p className="text-fg-body">Adding up your games…</p>}
        {score === 'error' && <Banner tone="danger">Couldn’t load your games. Check your connection and try again.</Banner>}
        {score?.together === 0 && (
          <p className="text-fg-body">
            {allTime ? 'No online games together yet.' : 'No online games together this month.'} Finish one and it shows up here.
          </p>
        )}
        {score?.together > 0 && (
          <>
            <p className="text-fg-body">
              {score.together} online {score.together === 1 ? 'game' : 'games'} together. Who finished ahead:
            </p>
            <ul>
              {row('You', score.me)}
              {row(friend.name, score.them)}
              {score.level > 0 && row('Level', score.level)}
            </ul>
          </>
        )}
      </div>
      <Button variant="secondary" fullWidth onClick={onClose}>Close</Button>
    </Modal>
  );
}
