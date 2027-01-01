import ResultsLayout, { Awards, Splash, Standings } from '../../../shared/components/Results';
import { StartBar } from '../../../shared/components/SetupLayout';
import { TEAM_STYLE } from '../../../shared/components/teams/teamStyle';
import { useRecordResult } from '../../../shared/hooks/useRecordResult';
import { ptsLabel } from '../../../shared/utils/podium';
import { TEAMS, teamOf } from '../../../shared/utils/teams';
import { Avatar, Badge, Button, Card, CardRow, Mark, useShowMore } from '../../../shared/ui';
import { KANA } from '../../../shared/ui/kanaText';
import { actAwards, winningTeams } from '../rules';
import descriptor from '../index';

// Final standings — the one screen that records the game (play-history rule:
// final results only, never a turn's reveal). The two teams are ranked and the
// whole winning team won (both, on a tie). Below them, every turn told back.
export default function AniActResults({ game, players, onPlayAgain, onBack, againLabel = 'Play again' }) {
  const winTeams = winningTeams(game.teamScores);
  const winners = players.filter((p) => winTeams.includes(teamOf(game, p.id)));
  const winnerIds = winners.map((p) => p.id);
  useRecordResult(descriptor.id, players, winnerIds, {
    places: Object.fromEntries(players.map((p) => [p.id, winnerIds.includes(p.id) ? 1 : 2])),
  });
  const tie = winTeams.length > 1;

  return (
    <ResultsLayout
      // The rows Standings builds: both teams.
      ceremony={2}
      game={descriptor}
      title="Final Scores"
      players={players}
      // Local only; online "again" returns everyone to the lobby.
      onBack={onBack}
      backLabel="← Back to setup"
      splash={(
        <Splash
          celebrate
          players={winners}
          stamp={tie ? 'Draw' : 'Winner'}
          kana={tie ? KANA.draw : KANA.winner}
          kicker={tie ? 'Both teams' : `${TEAM_STYLE[winTeams[0]].name} team`}
          score={ptsLabel(game.teamScores[winTeams[0]])}
        />
      )}
      bar={(
        // Null online for everyone but the host, who alone moves the room on.
        <StartBar
          width="split"
          status={onPlayAgain ? `${game.log.length} turn${game.log.length === 1 ? '' : 's'} played` : 'Waiting for the host…'}
          ready
        >
          {onPlayAgain && <Button variant="primary" size="lg" onClick={onPlayAgain}>{againLabel}</Button>}
        </StartBar>
      )}
    >
      <Standings
        build
        title="Teams"
        ranked={TEAMS
          .map((t) => ({ id: t, name: TEAM_STYLE[t].name, total: game.teamScores[t] }))
          .sort((x, y) => y.total - x.total)
          .map((t, i) => ({ ...t, position: tie ? 1 : i + 1 }))}
        score={(t) => String(t.total)}
        extra={(t) => <Badge tone={TEAM_STYLE[t.id].tone}>{game.teams[t.id].length} players</Badge>}
      />
      <Awards awards={actAwards(game.log, players)} />
      <Recap log={game.log} players={players} />
    </ResultsLayout>
  );
}

// Every turn: the card, who acted it, and whether their team got it.
function Recap({ log, players }) {
  const nameOf = (id) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const { isHidden, toggle } = useShowMore(log.length, 4, { noun: 'turns' });
  if (!log.length) return null;
  return (
    <Card title="Every turn" padding="sm" className="mb-6">
      {log.map((l, n) => (
        <CardRow key={l.turn} hidden={isHidden(n)}>
          <Avatar src={l.card?.imageUrl} alt="" size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-fg-helper">{nameOf(l.actor)} for {TEAM_STYLE[l.team].name}</span>
            <span className="block font-display text-lg font-extrabold text-fg-strong [overflow-wrap:anywhere]">
              {l.card?.name ?? (l.void ? 'Turn void' : 'Nobody knows')}
            </span>
          </span>
          <Mark yes={Boolean(l.got)} label={l.got ? 'Got it' : l.gaveUp ? 'Skipped' : 'Missed'} />
        </CardRow>
      ))}
      {toggle}
    </Card>
  );
}
