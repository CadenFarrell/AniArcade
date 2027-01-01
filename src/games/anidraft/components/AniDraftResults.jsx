import ResultsLayout, { Awards, Splash, Standings } from '../../../shared/components/Results';
import { StartBar } from '../../../shared/components/SetupLayout';
import { useRecordResult } from '../../../shared/hooks/useRecordResult';
import { fromRanked } from '../../../shared/utils/history';
import { splitPodium } from '../../../shared/utils/podium';
import { Avatar, Button, Card, useShowMore } from '../../../shared/ui';
import { roleOf } from '../roles';
import { draftAwards, isBuild, standings, winnersOf } from '../rules';
import { themeOf } from '../themes';
import { BuildStandings } from './BuildReveal';
import descriptor from '../index';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Final standings — the one screen that records the game (play-history rule:
// final results only, never a round's reveal). Points are roles won; votes
// received break a tie, and the rows say both so the tie-break is visible.
// Below them, every round's teams told back role by role, with what won — the
// recap a table argues over.
export default function AniDraftResults({ game, players, departedIds = [], onPlayAgain, onBack, againLabel = 'Play again' }) {
  const ranked = standings(players, game);
  const { winners, rest, stamp, kana } = splitPodium(ranked);
  useRecordResult(descriptor.id, players, winners.map((p) => p.id), fromRanked(ranked));

  return (
    <ResultsLayout
      ceremony={rest.length}
      game={descriptor}
      title="Final Scores"
      players={players}
      // Local only; online "again" returns everyone to the lobby.
      onBack={onBack}
      backLabel="← Back to setup"
      splash={winners.length > 0 && (
        <Splash
          celebrate
          players={winners}
          stamp={stamp}
          kana={kana}
          score={plural(winners[0].total, isBuild(game) ? 'win' : 'role')}
        >
          <p className="text-sm text-fg-body">{plural(winners[0].votes, 'vote')} received</p>
        </Splash>
      )}
      bar={(
        // Null online for everyone but the host, who alone moves the room on.
        <StartBar
          width="split"
          status={onPlayAgain ? `${plural(game.log.length, 'round')} drafted` : 'Waiting for the host…'}
          ready
        >
          {onPlayAgain && <Button variant="primary" size="lg" onClick={onPlayAgain}>{againLabel}</Button>}
        </StartBar>
      )}
    >
      <Standings
        build
        ranked={rest}
        departedIds={departedIds}
        score={(p) => String(p.total)}
        extra={(p) => <span className="text-xs text-fg-helper">{plural(p.votes, 'vote')}</span>}
      />
      <Awards awards={draftAwards(game.log, players, game.customRoles)} />
      <Recap game={game} players={players} />
    </ResultsLayout>
  );
}

// Every round: each role, the pick that won it and by whom, and under it what
// every other team put up for it, since the losing picks are half the argument.
//
// Each round is a card of five roles, so only the first shows until "Show
// all": three of them stacked under the standings and awards were the longest
// scroll on any results screen.
function Recap({ game, players }) {
  const nameOf = (id) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const { isHidden, toggle } = useShowMore(game.log.length, 1, { noun: 'rounds' });
  if (!game.log.length) return null;
  if (isBuild(game)) {
    return (
      <>
        {game.log.map((entry, n) => (
          <Card key={entry.round} title={`Round ${entry.round + 1}`} padding="sm" className="mb-6" hidden={isHidden(n)}>
            <p className="px-1 text-sm text-fg-helper">{themeOf(entry.theme).question}</p>
            <BuildStandings entry={entry} order={game.order} nameOf={nameOf} />
          </Card>
        ))}
        {toggle && <div className="-mt-3 mb-6">{toggle}</div>}
      </>
    );
  }
  return (
    <>
      {game.log.map((entry, n) => (
        <Card key={entry.round} title={`Round ${entry.round + 1}`} padding="sm" className="mb-6" hidden={isHidden(n)}>
          <ol>
            {entry.roles.map((roleId, i) => {
              const won = winnersOf(entry.tally[i], game.order);
              const top = won[0];
              const card = top ? entry.teams[top]?.[i] : null;
              // A tie wins for every tied team, so every tied card is named.
              const wonWith = won.map((id) => entry.teams[id]?.[i]?.name).filter(Boolean);
              const field = game.order
                .filter((id) => !won.includes(id) && entry.teams[id]?.[i])
                .map((id) => `${nameOf(id)}: ${entry.teams[id][i].name}`);
              return (
                // A round's roles are distinct, and their place is their identity.
                // The picks WRAP, never truncate: at phone width a tie's second
                // card and every losing pick after the first were cut to "…"
                // (browser playtest, 2026-11-04), and the losing picks are the
                // half of this list a table argues over.
                <li key={roleId} className="flex items-center gap-3 border-b border-line px-2 py-2 last:border-0">
                  <Avatar src={card?.imageUrl} alt="" size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-xs font-bold text-fg-helper">{roleOf(roleId, game.customRoles).name}</p>
                    <p className="break-words font-display text-base font-bold text-fg-strong">
                      {wonWith.length ? wonWith.join(' / ') : 'No votes'}
                    </p>
                    {field.length > 0 && (
                      <p className="break-words text-xs text-fg-helper">{field.join(', ')}</p>
                    )}
                  </div>
                  <span className="shrink-0 text-right text-sm font-bold text-fg-body">
                    {won.length ? won.map(nameOf).join(' & ') : '—'}
                  </span>
                </li>
              );
            })}
          </ol>
        </Card>
      ))}
      {toggle && <div className="-mt-3 mb-6">{toggle}</div>}
    </>
  );
}
