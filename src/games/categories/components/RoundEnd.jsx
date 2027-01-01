import ResultsLayout, { Splash } from '../../../shared/components/Results';
import NextButton from '../../../shared/components/NextButton';
import { StartBar } from '../../../shared/components/SetupLayout';
import { KANA } from '../../../shared/ui/kanaText';
import { getCategory } from '../categories';
import descriptor from '../index';
import EveryonesRound from './EveryonesRound';

/**
 * Everyone's round, side by side, at the end of one.
 *
 * The one screen where every clause is on show at once, which is the whole
 * reason it exists as a stop rather than as a jump straight to the next round:
 * the table spends a round each holding one clause, and this is where "we all
 * had shows about school" turns into a shared joke.
 *
 * A game of one round never comes here: its final scores carry the card.
 *
 * ITS OWN SCREEN, on the results frame every game ends on, rather than a card
 * inside the session's Screen: the splash goes to the round's top scorer (all
 * of them, on a tie; nobody, when nobody scored), and the way on is pinned to
 * the bottom of the viewport. `onBack` is local play's "Quit game", which the
 * session screen this used to sit inside carried.
 */
export default function RoundEnd({
  explain, players, roundNumber, totalRounds, isFinalRound,
  canAdvance, hostName, onNext, onFinish, onBack, backLabel,
}) {
  const nameOf = (id) => players.find((p) => p.id === id)?.name ?? 'Someone';

  const best = explain.reduce((n, row) => Math.max(n, row.points), 0);
  const leaders = best > 0
    ? explain.filter((row) => row.points === best)
      .map((row) => players.find((p) => p.id === row.playerId) ?? { id: row.playerId, name: nameOf(row.playerId) })
    : [];
  const leaderRow = explain.find((row) => best > 0 && row.points === best);

  return (
    <ResultsLayout
      game={descriptor}
      title={`Round ${roundNumber} of ${totalRounds}`}
      players={players}
      onBack={onBack}
      backLabel={backLabel}
      splash={leaders.length > 0 && (
        <Splash
          players={leaders}
          stamp={leaders.length > 1 ? 'Tied' : 'Round winner'}
          kana={KANA.round}
          score={`+${best}`}
        >
          {/* The clause only for an outright winner: on a tie, one clause under
              two names would read as theirs jointly. */}
          {leaders.length === 1 && leaderRow?.category && getCategory(leaderRow.category).label}
        </Splash>
      )}
      bar={(
        <StartBar
          width="split"
          status={canAdvance
            ? (isFinalRound ? 'That was the last round.' : `${totalRounds - roundNumber} round${totalRounds - roundNumber === 1 ? '' : 's'} to go`)
            : `Waiting for ${hostName || 'the host'} to move on…`}
          ready={canAdvance}
        >
          {canAdvance && (
            <NextButton variant="primary" size="lg" onClick={isFinalRound ? onFinish : onNext}>
              {isFinalRound ? 'See the final scores' : 'Next round →'}
            </NextButton>
          )}
        </StartBar>
      )}
    >
      <EveryonesRound explain={explain} players={players} />
    </ResultsLayout>
  );
}
