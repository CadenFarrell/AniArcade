// Settings + players + pack → the deal rules.js plays. One function so local
// play and the online host deal identically; everything it calls is pure.
import { dealBoard, dealQuiz, dealableTopics, enabledTopics, famousLinesFor } from './clues';
import { BOARD, QUIZ, CHOICE, TYPED } from './rules';
import { listsOf, showKeysFor } from './utils/pool';
import { portraitsFrom } from './utils/portraits';

/**
 * Returns { deal } or { error } — the error a sentence the setup screen can
 * show as-is, because the only failure here is "this pool cannot fill what was
 * asked for", and the fix is always a setting.
 *
 * `recent` is recent.js's readRecent(): what this device dealt lately, which
 * the deal prefers around. Passed in rather than read here, so this stays pure.
 */
export function buildDeal(index, players, settings, { rng = Math.random, recent = null } = {}) {
  if (!index) return { error: 'The questions haven’t loaded yet.' };
  // RTDB drops an empty list, so `?? []` for a pick that came through a room.
  const keys = showKeysFor(players, settings.pool, index, settings.showsOff ?? []);
  const answerStyle = settings.answerStyle === TYPED ? TYPED : CHOICE;
  const choices = answerStyle === CHOICE;
  if (!enabledTopics(settings.topicsOff).length) return { error: NO_TOPICS };
  // Typed answers leave out the choice-only topics ("which of these came
  // first?"), which can leave nothing at all.
  const topics = dealableTopics(settings.topicsOff, { choices });
  if (!topics.length) return { error: CHOICE_ONLY };
  const portraits = portraitsFrom(players);
  // What each player has seen, for wrong answers they would recognise.
  const lists = listsOf(players, settings.pool, index, settings.showsOff ?? []);
  // A room's settings came through RTDB, and a pre-setting room has no key:
  // anything but an explicit false keeps the default (on).
  const lines = famousLinesFor(settings.unconfirmedLines !== false);

  if (settings.format === QUIZ) {
    const res = dealQuiz(index, keys, { count: settings.quizLength, choices, topics, rng, recent, portraits, lines, lists });
    if (res.error) return { error: NOT_ENOUGH };
    return {
      deal: {
        format: QUIZ, answerStyle, questions: res.questions, categories: [], dailyDouble: null, final: null,
      },
    };
  }

  const res = dealBoard(index, keys, {
    categories: settings.categories,
    choices,
    dailyDouble: settings.dailyDouble,
    finalRound: settings.finalRound,
    topics,
    rng,
    recent,
    portraits,
    lines,
    lists,
  });
  if (res.error) return { error: NOT_ENOUGH };
  return {
    deal: {
      format: BOARD,
      answerStyle,
      categories: res.categories,
      dailyDouble: res.dailyDouble,
      final: res.final,
      questions: [],
    },
  };
}

const NOT_ENOUGH = 'There aren’t enough questions about these shows. '
  + 'Pick “Shows anyone has” or “Every popular show”, or turn on more categories.';
const NO_TOPICS = 'Every category is switched off. Switch at least one back on.';
const CHOICE_ONLY = 'These categories need multiple choice. Switch to it, or turn on another category.';
