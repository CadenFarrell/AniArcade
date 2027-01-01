import { Standings } from '../../../shared/components/Results';
import { ptsLabel } from '../../../shared/utils/podium';

const turns = (n) => `${n} turn${n === 1 ? '' : 's'}`;

// One round told back: who each player turned out to be, how many turns they
// took, and what it earned. On the stop between rounds, and on the final results
// of a one-round match, which has no such stop.
//
// `assignments` is local only: who everyone was, for a lock written before locks
// carried it.
export default function RoundStandings({ locks, assignments = [], title = 'This Round' }) {
  // Copied, never sorted in place: the locks come straight from game state.
  // Shaped as standings rows (id/position/total).
  const rows = [...locks]
    // Unsolved locks hold no place, so they sort after every solve.
    .sort((a, b) => (a.position ?? 99) - (b.position ?? 99))
    .map((lp) => ({ ...lp, id: lp.playerId, total: lp.points }));
  const isTied = (lp) => !lp.unsolved && rows.filter((o) => !o.unsolved && o.turnsUsed === lp.turnsUsed).length > 1;
  const characterOf = (lp) => lp.character?.name
    ?? assignments.find((a) => a.playerId === lp.playerId)?.character?.name
    ?? null;

  return (
    <Standings
      title={title}
      ranked={rows}
      score={(lp) => ptsLabel(`+${lp.points}`)}
      scoreClass="text-pop-lime"
      extra={(lp) => (
        <span className="min-w-0 shrink text-right text-sm text-fg-subtle">
          {characterOf(lp) && <span className="block truncate text-fg-helper">as {characterOf(lp)}</span>}
          {isTied(lp) && <span className="mr-2 font-display font-bold text-pop-amber">Tied</span>}
          {lp.unsolved && <span className="mr-2 font-display font-bold text-pop-red">Out</span>}
          {turns(lp.turnsUsed)}
        </span>
      )}
    />
  );
}
