import ResultsLayout, { Splash } from '../../../shared/components/Results';
import NextButton from '../../../shared/components/NextButton';
import { StartBar } from '../../../shared/components/SetupLayout';
import { Badge, Card } from '../../../shared/ui';
import { KANA } from '../../../shared/ui/kanaText';
import { getCategory } from '../categories';
import descriptor from '../index';
import PlayerFace from '../../../shared/components/PlayerFace';

/**
 * Everyone's round, side by side, at the end of one.
 *
 * The one screen where every clause is on show at once, which is the whole
 * reason it exists as a stop rather than as a jump straight to the next round:
 * the table spends a round each holding one clause, and this is where "we all
 * had shows about school" turns into a shared joke.
 *
 * The score separates "played and missed" from "never got going" — both
 * are zero, and a scoreboard that ran them together would accuse somebody whose
 * tab closed of having played badly.
 *
 * A GRID RATHER THAN A WRAPPING FLEX ROW. The badges used to drop under the name
 * on a narrow screen, which doubled the row height for exactly the players who
 * had the most to say; a fixed right-hand column keeps every score in one
 * vertical line, which is what makes it scannable as a scoreboard at all.
 *
 * ITS OWN SCREEN, on the results frame every game ends on, rather than a card
 * inside the session's Screen: the splash goes to the round's top scorer (all
 * of them, on a tie; nobody, when nobody scored), and the way on is pinned to
 * the bottom of the viewport. `onBack` is local play's "Quit session", which the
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
          width="md"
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
              <PlayerFace player={players.find((p) => p.id === row.playerId) ?? { id: row.playerId, name: nameOf(row.playerId) }} />
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-extrabold text-fg-strong">
                  {nameOf(row.playerId)}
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
    </ResultsLayout>
  );
}
