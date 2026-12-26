// What a miss costs, under the guess box: said before the guess, because people
// held back from guessing, unsure whether a wrong one put them out.
export default function GuessCost({ lastTurn }) {
  return (
    <p className="mb-3 text-sm text-fg-helper">
      {lastTurn
        ? 'If this is wrong, you’re out this round.'
        : 'A wrong guess only ends this turn. You can guess again.'}
    </p>
  );
}
