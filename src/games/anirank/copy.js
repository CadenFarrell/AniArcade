import { READER_BONUS } from './rules';

// Who scores what on a taste round, in the one set of words the round, its
// results and the rules sheet all use. Settled with Caden 2026-12-26, after a
// table could not tell how the player being guessed scored.
export const GUESSER_POINTS = `a point for each pair in the right order. The closest guess gets ${READER_BONUS} more.`;
export const SUBJECT_POINTS = 'the average of everyone’s guesses, before that bonus.';

/** The line over the board while a scored taste round is on, by role. */
export const pointsLine = (isSubject) => (isSubject
  ? 'You score the average of everyone’s guesses, so rank honestly.'
  : `A point for each pair in the right order. The closest guess gets ${READER_BONUS} more.`);

/** The subject's sum: "35, the average of 30 and 40." */
export function averageLine(guesses, score) {
  if (guesses.length === 1) return `${score}, the same as the one guess.`;
  return `${score}, the average of ${guesses.slice(0, -1).join(', ')} and ${guesses.at(-1)}.`;
}
