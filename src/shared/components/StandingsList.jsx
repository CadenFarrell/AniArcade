import { Badge, PlaceMark } from '../ui';

/** A standing board's rows, best first, `[{ id, name, total, played, wins, position }]`. `me` is this player's row id, or null. */
export default function StandingsList({ rows, me }) {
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
