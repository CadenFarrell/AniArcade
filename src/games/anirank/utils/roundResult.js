import { bestReaders, explainBoard, finalScores, truthFor } from '../rules';
import { getAxis, isOpinion } from '../axes';

/**
 * One finished round, judged: what its results screen and the final scores'
 * "Last round's boards" both draw. Every number comes from rules.js's own
 * scoring functions, so nothing on screen can disagree with the points banked.
 *
 * `truth` is null when there is nothing to judge against: an unscored round, or
 * a subject who never finished their board. `guesses` are the points the
 * subject's average was taken from, before the closest guess's bonus.
 */
export function roundResult({ players, boards, deck, axis: spec, subjectId, scoring = true }) {
  const axis = getAxis(spec);
  const opinion = isOpinion(axis);
  const state = { deck, boards, subjectId };
  const truth = scoring ? truthFor(state, { opinion }) : null;
  // The subject is never judged against the key, because they ARE it: doing so
  // returns a flawless board every time. Null is what explainBoard reads as
  // "no key".
  const isSubject = (id) => opinion && id === subjectId;
  const details = Object.fromEntries(players.map((p) => (
    [p.id, explainBoard(boards?.[p.id], deck, isSubject(p.id) ? null : truth)]
  )));
  const guessers = opinion && truth ? players.filter((p) => !isSubject(p.id)) : [];
  const guessScores = Object.fromEntries(guessers.map((p) => [p.id, details[p.id].score]));
  return {
    axis,
    opinion,
    truth,
    scored: Boolean(truth),
    size: deck.length,
    subject: players.find((p) => p.id === subjectId) ?? null,
    isSubject,
    details,
    guesses: Object.values(guessScores),
    readers: bestReaders(guessScores, subjectId),
    scores: finalScores(state, players.map((p) => p.id), { opinion, scoring }),
  };
}
