import { Banner, Button } from '../../../shared/ui';

// A remote player's turn ends the instant they ask or guess, so
// without this the answer to their question — or the fact that their guess was
// wrong — would never reach the screen they're actually looking at. Shows the
// most recent resolved action to everyone until the next one replaces it.
//
// `onFix(answer)` corrects a mis-tapped Yes or No (rules.correctAnswer). Online
// everyone but the asker gets it, the next guesser included, since they are
// often the one who answered. Local typed play shows the same banner for it.
export default function LastOutcomeBanner({ outcome, mine = false, onFix = null }) {
  if (!outcome) return null;
  const other = outcome.answer === 'Yes' ? 'No' : 'Yes';

  const tone = outcome.kind === 'guess'
    ? 'danger'
    : outcome.kind === 'unsure' ? 'warning'
    : outcome.answer === 'Yes'
      ? 'success'
      : 'info';

  return (
    <Banner tone={tone} className="mb-5 text-center">
      {outcome.kind === 'guess' ? (
        <p className="text-fg-strong">
          <strong className="text-fg-strong">{outcome.name}</strong> guessed &quot;{outcome.text}
          &quot;. Wrong, but still in.
        </p>
      ) : outcome.kind === 'question' ? (
        <>
          <p className="text-fg-strong">
            {outcome.corrected && <strong>Correction: </strong>}
            <strong className="text-fg-strong">{outcome.name}</strong> asked &quot;{outcome.text}&quot;{' '}
            <strong className={outcome.answer === 'Yes' ? 'text-pop-lime' : 'text-pop-red'}>
              {outcome.answer}
            </strong>
          </p>
          {/* No entryId: a result from a room on an older build. */}
          {onFix && outcome.entryId && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-sm text-fg-helper">
              <span>Tapped wrong?</span>
              <Button variant="neutral" size="sm" onClick={() => onFix(other)}>Change to {other}</Button>
            </div>
          )}
        </>
      ) : outcome.kind === 'unsure' ? (
        <p className="text-fg-strong">
          Nobody was sure about &quot;{outcome.text}&quot;.{' '}
          <strong>{mine ? 'Ask something else. You keep your turn.' : `${outcome.name} asks again.`}</strong>
        </p>
      ) : (
        <p className="text-fg-strong">
          <strong className="text-fg-strong">{outcome.name}</strong> ran out of time.
        </p>
      )}
    </Banner>
  );
}
