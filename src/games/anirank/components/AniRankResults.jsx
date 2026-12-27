import { roundResult } from '../utils/roundResult';
import { SUBJECT_POINTS, GUESSER_POINTS, averageLine } from '../copy';
import BoardList from './BoardList';
import { useCeremonyTiming } from '../../../shared/context/ceremonyContext';
import { computeRankedPlayers } from '../../../shared/utils/ranking';
import ResultsLayout, { Splash } from '../../../shared/components/Results';
import NextButton from '../../../shared/components/NextButton';
import { StartBar } from '../../../shared/components/SetupLayout';
import { Badge, Banner, Button, Card } from '../../../shared/ui';
import { KANA } from '../../../shared/ui/kanaText';
import { useSoundCue } from '../../../shared/hooks/useSoundCue';
import descriptor from '../index';

// The reveal. Shows the answer key once, then each player's board against it —
// on a fact axis the `value` is deliberately never rendered before this screen.
//
// Three shapes over one layout, because the only thing that really differs is
// where the answer key came from and whether it is worth points:
//
//   fact + scoring     the true order, then everyone against it
//   opinion + scoring  the subject's own board, then everyone's guess at it
//   scoring off        every board side by side, no key and no points
export default function AniRankResults({
  players, boards, deck, axis: axisSpec, subjectId, scoring = true, totalScores,
  roundScores = null, departedIds = [], onPlayAgain, playAgainLabel = 'Play again',
  // The match's way out early, beside the next round (null on its last round
  // and for an online guest), and the "Round 2 of 3" tag.
  onEndMatch = null, matchTag = null,
  // onBack is local-only: online "again" returns to the lobby, and there is no
  // local setup to go back to. Screen omits the row when it is undefined.
  onBack,
}) {
  // Rebuilt from the helpers the scoring used (utils/roundResult.js), so nothing
  // drawn below can disagree with the points awarded.
  const result = roundResult({ players, boards, deck, axis: axisSpec, subjectId, scoring });
  const { axis, opinion, subject, truth, scored, details, guesses, scores, isSubject } = result;

  // One shared ranking helper across the arcade, so ties behave the same way
  // here as they do on AniGuess's leaderboard.
  const ranked = scored ? computeRankedPlayers(players, totalScores) : players;

  // The headline names the best board OF THIS ROUND, not the leader: online
  // `totalScores` is the running room total, so the player in front may not be
  // the one who just played well. Ties share the billing rather than the first
  // name winning on alphabetical order.
  const contenders = players.filter((p) => !isSubject(p.id));
  const best = contenders.reduce((n, p) => Math.max(n, details[p.id].concordant), -1);
  const winners = contenders.filter((p) => details[p.id].concordant === best);
  const headline = scored && winners.length ? {
    perfect: details[winners[0].id].perfect,
    detail: details[winners[0].id],
    names: winners.map((p) => p.name),
  } : null;

  // History is recorded once per MATCH, on AniRankFinal — this screen is the
  // stop between rounds now (play-history rule: final results only).

  // The order coming out. A scored round's splash stamps with its own thud; an
  // unscored one has no splash, so it gets the plain reveal instead of silence.
  useSoundCue('reveal', headline ? null : 'unscored');

  return (
    <ResultsLayout
      game={descriptor}
      title="Results"
      subtitle={[`${axis.label}${opinion && subject ? ` · as ${subject.name} would` : ''}`, matchTag].filter(Boolean).join(' · ')}
      players={players}
      // The real order lands as a countdown, #10 up to #1, then the best board
      // is unveiled: the order coming out is the moment the round was for.
      ceremony={scored ? { rows: truth.length, order: 'reverse' } : null}
      onBack={onBack}
      backLabel="← Back to setup"
      // The splash names the best board OF THIS ROUND (see `headline`), wearing
      // that player's portrait. A perfect board is the rarest thing this game
      // produces — 45 of 45 comparisons — so it alone gets the "Perfect" stamp;
      // a merely-best board is the ordinary outcome of every round.
      splash={headline && (
        <Splash
          players={winners}
          stamp={headline.perfect ? 'Perfect' : winners.length > 1 ? 'Tied' : 'Best board'}
          kana={winners.length > 1 && !headline.perfect ? KANA.draw : KANA.winner}
          kicker={headline.perfect ? 'Got it perfect' : 'Best board this round'}
          title={headline.names.join(' & ')}
          score={`${headline.detail.concordant} / ${headline.detail.comparisons}`}
        >
          comparisons right
        </Splash>
      )}
      bar={(
        <StartBar width="md" status={axis.label} ready>
          {onEndMatch && <Button variant="secondary" size="lg" onClick={onEndMatch}>End match</Button>}
          {onPlayAgain && <NextButton variant="primary" size="lg" onClick={onPlayAgain}>{playAgainLabel}</NextButton>}
        </StartBar>
      )}
    >
      {scored && (
        <Card
          title={opinion
            ? `${subject ? `${subject.name}’s` : 'The subject’s'} actual order`
            : 'The real order'}
          padding="lg"
          className="mb-6"
        >
          <ol className="flex flex-col gap-1.5">
            {truth.map((item, i) => (
              <TruthRow key={item.id} index={i}>
                <span className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-pop-sm
                  bg-pop-lime font-display text-sm font-black text-paper">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate font-display text-base font-extrabold text-fg-strong">
                  {item.title}
                </span>
                {/* Only a fact axis has a number to show — an opinion round's
                    key is a person's taste, which has no units. */}
                {!opinion && item.value != null && (
                  <Badge tone="neutral">{axis.format(item.value)}</Badge>
                )}
              </TruthRow>
            ))}
          </ol>
        </Card>
      )}

      {!scored && (
        <Banner tone="warning" className="mb-6">
          {scoring
            ? 'No scores this round, because the player being guessed never finished their board.'
            : 'No points this round. Compare your boards.'}
        </Banner>
      )}

      <AfterSplash>
        {opinion && scored && <TastePoints subject={subject} guesses={guesses} score={scores[subjectId]} />}
        <BoardList
          title={scored ? 'Scores' : 'Everyone’s boards'}
          players={ranked}
          result={result}
          totals={scored}
          roundScores={roundScores}
          departedIds={departedIds}
          className="mb-6"
        />
      </AfterSplash>

    </ResultsLayout>
  );
}

// Who scored what on a taste round, and why: the subject never guesses, so their
// points looked like they came from nowhere, and nobody could say whether being
// the subject was good or bad (playtest, 2026-12-26). The sum is done out loud.
function TastePoints({ subject, guesses, score }) {
  const name = subject?.name ?? 'The subject';
  return (
    <Card title="How points work" padding="lg" className="mb-6">
      <ul className="flex flex-col gap-2 text-fg-body">
        <li><strong className="font-bold text-fg-strong">Everyone guessing:</strong> {GUESSER_POINTS}</li>
        <li><strong className="font-bold text-fg-strong">{name}:</strong> {SUBJECT_POINTS}</li>
      </ul>
      {guesses.length > 0 && (
        <p className="mt-3 font-bold text-fg-strong">{name} scored {averageLine(guesses, score)}</p>
      )}
    </Card>
  );
}

// One row of the real order, landing in the countdown when the screen is staged
// (ResultsLayout's ceremony, bottom first).
function TruthRow({ index, children }) {
  const staged = useCeremonyTiming();
  return (
    <li className={`flex items-center gap-3 ${staged ? 'reveal-row' : ''}`} style={staged?.style(index)}>
      {children}
    </li>
  );
}

// Everyone's boards, once the best one is out: the tangles would give the
// headline away before the countdown reached it.
function AfterSplash({ children }) {
  const staged = useCeremonyTiming();
  return <div className={staged ? 'reveal-row' : ''} style={staged?.after(500)}>{children}</div>;
}
