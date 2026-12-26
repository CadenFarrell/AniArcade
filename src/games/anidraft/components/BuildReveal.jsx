import { Badge, Card, Icon } from '../../../shared/ui';
import { lastEntry, winnersOf } from '../rules';
import { themeOf } from '../themes';
import BuildParts from './BuildParts';

const votesText = (n) => `${n} vote${n === 1 ? '' : 's'}`;

/** One round's builds, most votes first: the reveal, and the final recap. */
export function BuildStandings({ entry, order, nameOf }) {
  const counts = entry.tally[0] ?? {};
  const winners = winnersOf(counts, order);
  const rows = [...order].sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0));
  return (
    <>
      <ol>
        {rows.map((id) => (
          <li key={id} className="border-b border-line px-1 py-3 text-fg-strong last:border-0">
            <div className="mb-1 flex items-center gap-3">
              <p className="min-w-0 flex-1 font-display text-lg font-bold [overflow-wrap:anywhere]">{nameOf(id)}</p>
              <span className="shrink-0 text-sm font-bold text-fg-body">{votesText(counts[id] ?? 0)}</span>
              {winners.includes(id) && <Badge tone="amber"><Icon name="crown" /> +1</Badge>}
            </div>
            <BuildParts roles={entry.roles} slots={entry.teams[id]} />
          </li>
        ))}
      </ol>
      {winners.length > 1 && <p className="px-1 pt-1 text-sm text-fg-helper">A tie. Each scores the point.</p>}
    </>
  );
}

// "Best build"'s reveal: one press shows every build with its votes.
export default function BuildReveal({ game, players, youId = null }) {
  const entry = lastEntry(game);
  if (!entry) return null;
  const nameOf = (id) => (id === youId ? 'You' : players.find((p) => p.id === id)?.name ?? 'Someone');
  const { question } = themeOf(entry.theme);
  if (game.shown === 0) {
    return (
      <Card padding="md" className="mb-5 text-center">
        <p className="text-lg font-bold text-fg-strong">{question}</p>
      </Card>
    );
  }
  return (
    <Card title={question} padding="sm" className="mb-4">
      <BuildStandings entry={entry} order={game.order} nameOf={nameOf} />
    </Card>
  );
}
