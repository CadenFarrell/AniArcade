import ResultsLayout, { Awards, Splash, Standings } from '../../../shared/components/Results';
import { StartBar } from '../../../shared/components/SetupLayout';
import { Button } from '../../../shared/ui';
import { computeRankedPlayers } from '../../../shared/utils/ranking';
import { splitPodium, ptsLabel } from '../../../shared/utils/podium';
import descriptor from '../index';
import EveryonesRound from './EveryonesRound';
import { useRecordResult } from '../../../shared/hooks/useRecordResult';
import { fromRanked } from '../../../shared/utils/history';
import { tagAwards } from '../rules';

// End of session. computeRankedPlayers handles the tie rule (two players tied
// for 2nd are both 2nd, and the next is 3rd) so this screen never does its own
// sorting — every game in the arcade ends on the same leaderboard semantics.
//
// Nobody here imported a list for this game, but the portraits still come from
// their profiles when they have one — the same faces the setup slots wore —
// and a player with none gets the bare panel and their initial.
export default function AniTagResults({
  players, totalScores, log = [],
  // A one-round game's rows (rules.explainRound): it had no round screen to show them on.
  explain = null,
  onPlayAgain, onBack,
  playAgainLabel = 'Play again', backLabel = 'Change settings',
}) {
  const ranked = computeRankedPlayers(players, totalScores);
  const { winners, rest, stamp, kana } = splitPodium(ranked);
  // The finished game, into each seated profile's history (utils/history.js).
  useRecordResult(descriptor.id, players, winners.map((p) => p.id), fromRanked(ranked));
  const top = winners[0]?.total ?? 0;

  return (
    <ResultsLayout
      ceremony={rest.length}
      game={descriptor}
      title="Final scores"
      players={players}
      splash={winners.length > 0 && (
        <Splash celebrate players={winners} stamp={stamp} kana={kana} score={ptsLabel(top)} />
      )}
      bar={(
        // Null online for everyone but the host — only they can move the room
        // on, and a button that silently does nothing is worse than none.
        <StartBar width="split" status={onPlayAgain ? `${players.length} players` : 'Waiting for the host…'} ready>
          <Button variant="neutral" size="lg" onClick={onBack}>{backLabel}</Button>
          {onPlayAgain && (
            <Button variant="primary" size="lg" onClick={onPlayAgain}>{playAgainLabel}</Button>
          )}
        </StartBar>
      )}
    >
      <Standings build ranked={rest} />
      {explain?.length > 0 && <EveryonesRound explain={explain} players={players} />}
      <Awards awards={tagAwards(log, players)} />
    </ResultsLayout>
  );
}
