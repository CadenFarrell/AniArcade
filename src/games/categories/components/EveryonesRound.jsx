import { Badge, Card } from '../../../shared/ui';
import PlayerFace from '../../../shared/components/PlayerFace';
import { getCategory } from '../categories';

/**
 * Everyone's category, what they ended on and what it earned, side by side. On
 * the stop between rounds, and on the final scores of a one-round game, which
 * has no such stop. `explain` is rules.explainRound's rows.
 *
 * A GRID RATHER THAN A WRAPPING FLEX ROW. The badges used to drop under the name
 * on a narrow screen, which doubled the row height for exactly the players who
 * had the most to say; a fixed right-hand column keeps every score in one
 * vertical line, which is what makes it scannable as a scoreboard at all.
 *
 * The score separates "played and missed" from "never got going": both are
 * zero, and a scoreboard that ran them together would accuse somebody whose tab
 * closed of having played badly.
 */
export default function EveryonesRound({ explain, players }) {
  const playerOf = (row) => players.find((p) => p.id === row.playerId) ?? { id: row.playerId, name: 'Someone' };
  return (
    <Card title="Everyone’s round" padding="lg" className="mb-6">
      {explain.map((row) => {
        // What they ended on: the declaration that landed, or the last miss.
        const line = row.guess ? `${row.solved ? 'Got it with' : 'Guessed'} “${row.guess}”` : null;
        return (
          <div
            key={row.playerId}
            className="grid grid-cols-[auto_1fr_auto_3rem] items-center gap-3 border-b border-line
              py-3 last:border-0"
          >
            <PlayerFace player={playerOf(row)} />
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-extrabold text-fg-strong">
                {playerOf(row).name}
              </p>
              <p className="truncate text-sm text-fg-helper">
                {row.category ? getCategory(row.category).label : 'Category not revealed'}
              </p>
              {line && <p className="truncate text-sm text-fg-subtle">{line}</p>}
            </div>
            {row.took ? (
              <Badge tone={row.solved ? 'lime' : 'red'}>
                {row.solved ? `${row.used} name${row.used === 1 ? '' : 's'}` : 'missed'}
              </Badge>
            ) : (
              <Badge tone="neutral">no turn</Badge>
            )}
            {/* A +0 is a result the table reads, not a disabled control, so it
                takes the quietest LEGIBLE role — fg-disabled is exempt from
                4.5:1 only because WCAG exempts disabled controls. */}
            <span
              className={`text-right font-display text-lg font-extrabold
                ${row.points > 0 ? 'text-pop-amber' : 'text-fg-subtle'}`}
            >
              +{row.points}
            </span>
          </div>
        );
      })}
    </Card>
  );
}
