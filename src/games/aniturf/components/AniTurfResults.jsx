import ResultsLayout, { Awards, Splash, Standings } from '../../../shared/components/Results';
import { StartBar } from '../../../shared/components/SetupLayout';
import { computeRankedPlayers } from '../../../shared/utils/ranking';
import { Badge, Button } from '../../../shared/ui';
import { KANA } from '../../../shared/ui/kanaText';
import { teamOf, turfAwards } from '../rules';
import ClueLog from './ClueLog';
import TurfBoard from './TurfBoard';
import { winLine } from './winLine';
import { TEAM_STYLE } from '../../../shared/components/teams/teamStyle';
import descriptor from '../index';
import { useRecordResult } from '../../../shared/hooks/useRecordResult';

// The end of a game. The splash is the winning team — every one of them, since
// a team win is shared — and the standings count wins across the session, a
// win for each player on the winning team. Below them the final board, with
// whose everybody was, and the clue log: the recap a table actually argues over.
export default function AniTurfResults({
  game, players, totalScores, departedIds = [], onPlayAgain, playAgainLabel = 'Play again', onChangeTeams,
}) {
  const s = TEAM_STYLE[game.winner];
  const winners = players.filter((p) => game.teams[game.winner]?.includes(p.id));
  const ranked = computeRankedPlayers(players, totalScores);
  // Into each seated profile's history (utils/history.js): the whole winning
  // team won, everyone else came second. The standings above count wins across
  // the session, so they are not this game's places.
  const winnerIds = winners.map((p) => p.id);
  useRecordResult(descriptor.id, players, winnerIds, {
    places: Object.fromEntries(players.map((p) => [p.id, winnerIds.includes(p.id) ? 1 : 2])),
  });
  return (
    <ResultsLayout
      ceremony={ranked.length}
      game={descriptor}
      title="Final Board"
      subtitle={`${s.name} takes the turf.`}
      players={players}
      splash={(
        <Splash players={winners} stamp="Winner" kana={KANA.winner} kicker={`${s.name} team`}>
          {winLine(game)}
        </Splash>
      )}
      bar={(
        <StartBar status={`${s.name} wins this one.`} ready width="md">
          {onChangeTeams && (
            <Button variant="secondary" size="lg" onClick={onChangeTeams}>Change teams</Button>
          )}
          {onPlayAgain && (
            <Button variant="primary" size="lg" onClick={onPlayAgain}>{playAgainLabel}</Button>
          )}
        </StartBar>
      )}
    >
      <Standings
        build
        title="Wins"
        // Only this game's winners tick: everyone else's session total is unchanged.
        previous={Object.fromEntries(ranked.map((p) => [p.id, winnerIds.includes(p.id) ? p.total - 1 : p.total]))}
        ranked={ranked}
        departedIds={departedIds}
        extra={(p) => {
          const team = teamOf(game, p.id);
          return team ? <Badge tone={TEAM_STYLE[team].tone}>{TEAM_STYLE[team].name}</Badge> : null;
        }}
      />
      <Awards awards={turfAwards(game, players)} />
      <TurfBoard board={game.board} marks={game.marks} keyView={game.reveal} />
      <ClueLog game={game} players={players} />
    </ResultsLayout>
  );
}
