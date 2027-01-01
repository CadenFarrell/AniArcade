import { useMemo } from 'react';
import ResultsLayout, { Splash, Standings } from '../../../shared/components/Results';
import NextButton from '../../../shared/components/NextButton';
import RoundStandings from './RoundStandings';
import { StartBar } from '../../../shared/components/SetupLayout';
import { Button } from '../../../shared/ui';
import { KANA } from '../../../shared/ui/kanaText';
import { computeRankedPlayers } from '../../../shared/utils/ranking';
import descriptor from '../index';
import { isEndless, isFinalRound } from '../../../shared/utils/match';
import { ptsLabel } from '../../../shared/utils/podium';

// The stop between rounds, on the same frame as the final leaderboard: the
// splash goes to this round's best — fewest turns to solve, everyone tied for it —
// not to the overall leader — the total is the second list, and the leader
// there is often somebody else. A one-round match never comes here (rules.js's
// roundEndView): its totals are the round's.
export default function RoundEnd({
  players, lockedPositions, roundNumber, totalScores, departedIds = [],
  // Local pass-and-play has one device and one set of controls, so it has no
  // host concept at all — default to "you're in charge" and LocalGame keeps
  // working untouched. Only the online round end passes these.
  isHost = true, hostName = '',
  onNewRound, onEndSession,
  // The match length (shared/utils/match.js; 0 is endless). On its last round
  // the only way on is the final leaderboard.
  rounds = 0,
  // Local only: who everyone was, for a lock written before locks carried it.
  assignments = [],
}) {
  const last = isFinalRound(roundNumber, rounds);
  const ranked = useMemo(
    () => computeRankedPlayers(players, totalScores),
    [players, totalScores]
  );

  const firsts = lockedPositions.filter((lp) => lp.position === 1);
  const leaders = firsts.map((lp) => players.find((p) => p.id === lp.playerId) ?? { id: lp.playerId, name: lp.name });
  const turns = (n) => `${n} turn${n === 1 ? '' : 's'}`;

  return (
    <ResultsLayout
      game={descriptor}
      title={`Round ${roundNumber} Done!`}
      subtitle={isEndless(rounds) ? null : `${roundNumber} of ${rounds}${last ? ', the last round' : ''}`}
      players={players}
      splash={firsts.length > 0 && (
        <Splash
          players={leaders}
          stamp={firsts.length > 1 ? 'Tied' : 'Round winner'}
          kana={KANA.round}
          score={ptsLabel(`+${firsts[0].points}`)}
        >
          in {turns(firsts[0].turnsUsed)}
        </Splash>
      )}
      bar={(
        // aria-live (in StartBar) because for a non-host this line is the only
        // thing that changes when the host moves the room on, and it stands in
        // for a control that would otherwise have taken focus.
        <StartBar
          width="split"
          status={isHost
            ? `${roundNumber} round${roundNumber === 1 ? '' : 's'} played`
            : `Waiting for ${hostName || 'the host'} to ${last ? 'show the final results' : 'start the next round'}…`}
          ready={isHost}
        >
          {isHost && (last ? (
            <NextButton variant="primary" size="lg" onClick={onEndSession}>Final Results →</NextButton>
          ) : (
            <>
              <Button variant="neutral" size="lg" onClick={onEndSession}>End game</Button>
              <NextButton variant="primary" size="lg" onClick={onNewRound}>Next round</NextButton>
            </>
          ))}
        </StartBar>
      )}
    >
      <RoundStandings locks={lockedPositions} assignments={assignments} />
      <Standings
        title="Total Scores"
        ranked={ranked}
        departedIds={departedIds}
        score={(p) => ptsLabel(p.total)}
        scoreClass="text-pop-purple"
      />
    </ResultsLayout>
  );
}
