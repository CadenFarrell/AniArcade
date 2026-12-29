// AniDodge's rules: pure functions over the game state, no React, no storage,
// no network. Each move returns `{ patch }`; an empty patch means "refused",
// which the online hook relies on to abort its transaction.
//
// The game (Caden's "Dodge the judge", settled 2026-12-10): ONE judge for the
// whole game — a referee, not a contestant — and everyone else a dodger with
// lives. Each round a prompt comes up; the judge and every dodger still in
// type one answer in secret against a clock; then all are revealed. A dodger
// loses a life when their answer
//   - is the judge's ("caught"),
//   - does not fit the prompt ("unfit": the arcade knows it is wrong, or the
//     table rejected it),
//   - is blank when the clock runs out ("blank"), or
//   - repeats one of their own earlier answers ("repeat").
// One life a round at most. The prompts narrow round by round (prompts.js),
// which is what pushes answers together. The last dodger standing wins.
//
//   game: { id, judgeId, order, lives, startLives, mode, answerMs, round,
//           phase, rung, options, deadlineAt, submitted, answers, fair,
//           spent, outOn, result, log }
//
//   phase: 'prompt' → 'answer' → 'review' → 'outcome' → 'prompt' … → 'finished'
//
// **The judge's answer is held to the prompt too.** One the arcade knows is
// wrong, or one they gave before, cannot be locked (`refusal`); one the table
// rejects after the reveal catches nobody that round (bad answers still cost
// dodgers). A blank judge catches nobody.
//
// **A round that would knock out everyone still in doesn't count** (Caden's
// call): nobody loses a life, and the prompts narrow on until one dodger
// survives a round the others don't.
//
// **Taking turns to judge** (a setting; Caden, 2026-12-29). `judges` is the whole
// judging order, one id a round, written at the start so everybody judges the
// same number of times; `order` is then everybody, and `scores` replaces lives.
// A dodger scores for a good answer the judge didn't give, the judge for each
// dodger caught, and nobody is ever out. A game without `judges` is a one-judge
// game, so a room or a save from before the setting reads as what it was.
//
// **Time.** Nothing here reads a clock; rules take `now` (server time online).
// Locally there is no shared deadline at all — each player's clock starts when
// they hold the device (LocalClock), and a run-out is a blank submitted by the
// screen — so `deadlineAt` stays null.

import { award, clearLeader, tally as countIds, times } from '../../shared/utils/awards';
import { sameAnswer } from './answers';
import { PROMPT_MAX, PROMPT_MIN, writtenRung } from './prompts';

// A judge and two dodgers: with one dodger, "last one standing" is decided
// before the first round.
export const MIN_PLAYERS = 3;
export const ONLINE_MIN_PLAYERS = 3;
// A runaway guard: lives and narrowing end a game long before this.
export const MAX_ROUNDS = 30;
// Answers locked in the last instant land before the round closes on them.
export const ANSWER_GRACE_MS = 1000;
// Online, how long after the deadline a device's answer may still be
// published before the round closes without it (and counts it blank).
export const PUBLISH_GRACE_MS = 5000;

export const MODES = { LADDER: 'ladder', PICK: 'pick', WRITE: 'write' };

/** Every reason a dodger can lose a life, in the order a round checks them. */
export const REASONS = {
  blank: 'No answer',
  repeat: 'Said it before',
  unfit: 'Doesn’t fit',
  caught: 'Caught by the judge',
  left: 'Left',
};

const roundReset = () => ({
  phase: 'prompt',
  rung: null,
  options: [],
  deadlineAt: null,
  submitted: {},
  answers: {},
  fair: {},
  result: null,
});

/**
 * A new game. `dodgerIds` in seat order; `id` stamps every secret answer
 * written in this game, so last game's round 1 never reads as this game's.
 */
export function startGame({ id = null, judgeId, dodgerIds, judges = null, lives = 3, mode = MODES.LADDER, answerMs = 30_000 }) {
  const turns = Boolean(judges?.length);
  return {
    id: id ?? `g${Math.random().toString(36).slice(2, 10)}`,
    judgeId: turns ? judges[0] : judgeId,
    order: [...dodgerIds],
    // Taking turns: who judges each round, and everybody's points. Then
    // `dodgerIds` is the whole table and nobody has lives to lose.
    judges: turns ? [...judges] : [],
    scores: turns ? Object.fromEntries(dodgerIds.map((d) => [d, 0])) : {},
    lives: turns ? {} : Object.fromEntries(dodgerIds.map((d) => [d, lives])),
    startLives: lives,
    mode: Object.values(MODES).includes(mode) ? mode : MODES.LADDER,
    answerMs,
    round: 0,
    spent: {},
    outOn: {},
    log: [],
    prevRung: null,
    ...roundReset(),
  };
}

// ── Who is in ──────────────────────────────────────────────────────────────

/** Whether the judging goes round the table (points), rather than one judge all game (lives). */
export const isTurns = (game) => (game?.judges ?? []).length > 0;

/** Everyone in the game. With one judge they come first; taking turns it is seat order, so nobody's place moves. */
export const seatIds = (game) => (isTurns(game) ? [...game.order] : [game?.judgeId, ...(game?.order ?? [])].filter(Boolean));

/** The next round somebody here is down to judge, or null: a turn whose judge is away is missed. */
export function nextTurn(game, activeIds = null) {
  const judges = game?.judges ?? [];
  for (let r = game.round + 1; r < judges.length; r++) {
    if (!activeIds || activeIds.includes(judges[r])) return r;
  }
  return null;
}

/** Who dodges this round: those with a life left, or taking turns everyone but the judge (and, given `activeIds`, still here). */
export function aliveIds(game, activeIds = null) {
  if (isTurns(game)) return game.order.filter((id) => id !== game.judgeId && (!activeIds || activeIds.includes(id)));
  return (game?.order ?? []).filter((id) => (game.lives?.[id] ?? 0) > 0 && (!activeIds || activeIds.includes(id)));
}

/** Who answers this round: the judge, then every dodger still in. */
export function answererIds(game, activeIds = null) {
  const judge = game?.judgeId && (!activeIds || activeIds.includes(game.judgeId)) ? [game.judgeId] : [];
  return [...judge, ...aliveIds(game, activeIds)];
}

export const isJudge = (game, id) => Boolean(id) && game?.judgeId === id;

// ── The prompt ─────────────────────────────────────────────────────────────

/**
 * The dealt rung for round `round` (ladder mode, or the rung the judge picked
 * or wrote): opens the answer phase. `now` sets the shared deadline (online);
 * null leaves each local player's own clock to the screen.
 */
export function setRung(game, round, rung, now = null) {
  if (game.phase !== 'prompt' || game.round !== round || !rung) return { patch: {} };
  return {
    patch: {
      phase: 'answer',
      rung,
      options: [],
      deadlineAt: now == null ? null : now + game.answerMs,
    },
  };
}

/** "Judge picks": the rungs on offer, dealt once a round. */
export function offerOptions(game, round, options) {
  if (game.phase !== 'prompt' || game.round !== round || game.options.length || !options?.length) return { patch: {} };
  return { patch: { options } };
}

/** The judge picks one of the offered rungs. */
export function pickOption(game, by, i, now = null) {
  if (!isJudge(game, by) || game.mode !== MODES.PICK) return { patch: {} };
  return setRung(game, game.round, game.options[i] ?? null, now);
}

/** Why a written prompt cannot be used, or null. */
export function promptRefusal(text) {
  const t = String(text ?? '').trim();
  if (t.length < PROMPT_MIN) return 'Write a prompt first.';
  if (t.length > PROMPT_MAX) return `Keep it under ${PROMPT_MAX} characters.`;
  return null;
}

/** "Judge writes": the judge's own prompt. Every answer to it goes to the table. */
export function writePrompt(game, by, text, now = null) {
  if (!isJudge(game, by) || game.mode !== MODES.WRITE || promptRefusal(text)) return { patch: {} };
  return setRung(game, game.round, writtenRung(text, game.round), now);
}

// ── Answers ────────────────────────────────────────────────────────────────

const spentBy = (game, id) => game.spent?.[id] ?? [];
/** Whether `answer` repeats one `id` gave in an earlier round. */
export const isRepeat = (game, id, answer) => spentBy(game, id).some((s) => sameAnswer(s, answer));

/**
 * Why this answer cannot be locked in, or null. Only the judge is ever
 * refused: an answer the arcade knows does not fit, or one they gave before,
 * would let the judge catch nobody on purpose — or catch a dodger with an
 * answer nobody could fairly have dodged. A dodger may lock anything; a bad
 * answer costs them a life at the reveal.
 */
export function refusal(game, id, answer) {
  if (!isJudge(game, id) || !answer?.text) return null;
  if (answer.verdict === 'wrong') return `That doesn’t fit${answer.why ? `: ${answer.why}` : ''}. Try another.`;
  if (isRepeat(game, id, answer)) return 'You said that in an earlier round. Try another.';
  return null;
}

const mayAnswer = (game, id, now) => game.phase === 'answer'
  && answererIds(game).includes(id)
  && !game.submitted[id]
  && (now == null || game.deadlineAt == null || now <= game.deadlineAt + ANSWER_GRACE_MS);

/**
 * Online: `id` has locked an answer (which waits, owner-read, in their
 * secrets node until the round publishes). Local play uses `submit`.
 */
export function markSubmitted(game, id, now = null) {
  if (!mayAnswer(game, id, now)) return { patch: {} };
  return { patch: { submitted: { ...game.submitted, [id]: true } } };
}

/**
 * Local: `id` locks `answer` (graded by the caller, answers.js's judgeAnswer;
 * `''` text is a pass or a run-out). The answer goes straight into the round —
 * the one device keeps it hidden by what it shows, and the reveal is after
 * the last player has answered.
 */
export function submit(game, id, answer, now = null) {
  if (!mayAnswer(game, id, now) || refusal(game, id, answer)) return { patch: {} };
  return {
    patch: {
      submitted: { ...game.submitted, [id]: true },
      answers: { ...game.answers, [id]: cleanAnswer(answer) },
    },
  };
}

/** Everyone still due to answer has locked in. */
export function everyoneSubmitted(game, activeIds = null) {
  const due = answererIds(game, activeIds);
  return due.length > 0 && due.every((id) => game.submitted[id]);
}

/**
 * Online: each device publishes its own locked answer once everyone is in or
 * the clock has run out — never sooner, or a phone reading the room would see
 * the judge's answer before typing its own.
 */
export function publishAnswer(game, id, answer) {
  if (game.phase !== 'answer' || !game.submitted[id] || game.answers[id] || !answer) return { patch: {} };
  return { patch: { answers: { ...game.answers, [id]: cleanAnswer(answer) } } };
}

/** Every active answerer who locked in has published. */
export function everyonePublished(game, activeIds = null) {
  const due = answererIds(game, activeIds);
  return due.length > 0 && due.every((id) => game.answers[id]);
}

const BLANK = { text: '', verdict: 'wrong', key: '', label: '', why: 'blank' };

function cleanAnswer(a) {
  const text = String(a?.text ?? '').trim();
  if (!text) return { ...BLANK };
  const verdict = ['right', 'wrong', 'pending'].includes(a.verdict) ? a.verdict : 'pending';
  return {
    text: text.slice(0, 120),
    verdict,
    key: String(a.key ?? ''),
    label: String(a.label || text).slice(0, 120),
    ...(a.why ? { why: String(a.why).slice(0, 80) } : {}),
  };
}

/**
 * Ends the answer phase: whoever is due and has no answer in is blank, each
 * dodger's repeat is marked, and the round goes to the reveal. Without
 * `force` it waits for every active answerer's answer; `force` is the clock.
 */
export function closeAnswers(game, activeIds = null, { force = false } = {}) {
  if (game.phase !== 'answer') return { patch: {} };
  if (!force && !everyonePublished(game, activeIds)) return { patch: {} };
  const answers = { ...game.answers };
  for (const id of answererIds(game)) {
    if (!answers[id]) answers[id] = { ...BLANK };
    else if (!isJudge(game, id) && answers[id].text && isRepeat(game, id, answers[id])) {
      answers[id] = { ...answers[id], repeat: true };
    }
  }
  return { patch: { phase: 'review', answers } };
}

// ── The reveal: the table rules ────────────────────────────────────────────

/**
 * Who votes on `targetId`'s answer: everyone at the table who is here, bar
 * its owner — the judge, the dodgers still in and the ones already out.
 */
export function judgesFor(game, targetId, activeIds = null) {
  return seatIds(game).filter((id) => id !== targetId && (!activeIds || activeIds.includes(id)));
}

/**
 * AniName's majority (its rules.tally): accepted once half the judges say yes
 * (a tie goes to the answer), rejected once more than half say no.
 */
export function tallyVotes(answer, judges) {
  const n = judges.length;
  if (!n) return null;
  const votes = answer?.votes ?? {};
  const yes = judges.filter((id) => votes[id] === true).length;
  const no = judges.filter((id) => votes[id] === false).length;
  if (yes > 0 && yes * 2 >= n) return 'right';
  if (no * 2 > n) return 'wrong';
  return null;
}

/**
 * A ruling on a pending answer. Locally one tap is the table's ruling; online
 * (`vote`) it is one vote, and the majority decides.
 */
export function rule(game, voterId, targetId, accept, activeIds = null, { vote = false } = {}) {
  const a = game.answers?.[targetId];
  if (game.phase !== 'review' || !a || a.verdict !== 'pending') return { patch: {} };
  if (voterId === targetId && judgesFor(game, targetId, activeIds).length > 0) return { patch: {} };
  let next;
  if (vote) {
    const votes = { ...(a.votes ?? {}), [voterId]: Boolean(accept) };
    const decided = tallyVotes({ votes }, judgesFor(game, targetId, activeIds));
    next = decided ? decidedAnswer(a, decided === 'right', votes) : { ...a, votes };
  } else {
    next = decidedAnswer(a, accept);
  }
  return { patch: { answers: { ...game.answers, [targetId]: next } } };
}

function decidedAnswer(a, accept, votes = undefined) {
  return {
    ...a,
    verdict: accept ? 'right' : 'wrong',
    why: accept ? 'table' : 'table said no',
    ...(votes ? { votes } : {}),
  };
}

/**
 * Whether `id`'s answer was marked wrong by the arcade (not blank, not a
 * repeat, not the table's own no) — one its owner may send to the table, since
 * the facts are per franchise and a later season's studio can be ruled out
 * wrongly.
 */
export function challengeable(game, id) {
  const a = game.answers?.[id];
  return Boolean(a && a.verdict === 'wrong' && a.text && !a.repeat && a.why !== 'table said no' && a.why !== 'blank');
}

/** The owner sends their wrong answer to the table. */
export function challenge(game, id) {
  if (game.phase !== 'review' || !challengeable(game, id)) return { patch: {} };
  const a = game.answers[id];
  return { patch: { answers: { ...game.answers, [id]: { ...a, verdict: 'pending', why: 'challenged', votes: {} } } } };
}

/** The owner takes the arcade's "wrong" (online: so the round can settle). */
export function acceptWrong(game, id) {
  if (game.phase !== 'review' || !challengeable(game, id) || game.fair[id]) return { patch: {} };
  return { patch: { fair: { ...game.fair, [id]: true } } };
}

/** Answers still waiting on the table. */
export const pendingIds = (game) => Object.keys(game?.answers ?? {}).filter((id) => game.answers[id]?.verdict === 'pending');

/**
 * Whether the reveal can settle: nothing pending, and (unless `force`, the
 * local table's Continue) every owner here with a challengeable "wrong" has
 * either challenged it or taken it.
 */
export function reviewDone(game, activeIds = null, { force = false } = {}) {
  if (game.phase !== 'review' || pendingIds(game).length) return false;
  if (force) return true;
  return Object.keys(game.answers).every((id) => !challengeable(game, id) || game.fair[id]
    || (activeIds && !activeIds.includes(id)));
}

// ── The outcome ────────────────────────────────────────────────────────────

/** Who the judge caught, out of a round's `lost`. */
export const caughtIn = (lost) => Object.keys(lost ?? {}).filter((id) => lost[id] === 'caught');

/** Why a dodger loses a life this round, or null: the first of REASONS that applies. */
export function lossFor(game, id, judgeValid) {
  const a = game.answers?.[id];
  if (!a || !a.text) return 'blank';
  if (a.repeat) return 'repeat';
  if (a.verdict === 'wrong') return 'unfit';
  if (judgeValid && sameAnswer(a, game.answers[game.judgeId])) return 'caught';
  return null;
}

/**
 * Settles the round once the reveal is done: lives, who is out, what is spent,
 * the log line. A dodger who left mid-round is out (`left`). Then 'outcome',
 * whose `result.over` says whether the game ends after it.
 */
export function settleRound(game, activeIds = null, { force = false } = {}) {
  if (!reviewDone(game, activeIds, { force })) return { patch: {} };
  const judge = game.answers[game.judgeId];
  const judgeValid = Boolean(judge?.text && judge.verdict === 'right');
  const alive = aliveIds(game);
  const lost = {};
  for (const id of alive) {
    if (activeIds && !activeIds.includes(id)) { lost[id] = 'left'; continue; }
    const why = lossFor(game, id, judgeValid);
    if (why) lost[id] = why;
  }
  const turns = isTurns(game);
  // Everyone still here would go out together: the round doesn't count.
  const here = alive.filter((id) => lost[id] !== 'left');
  const wipe = !turns && here.length > 0 && here.every((id) => lost[id] && (game.lives[id] ?? 0) <= 1);

  const lives = { ...game.lives };
  const outOn = { ...game.outOn };
  for (const [id, why] of turns ? [] : Object.entries(lost)) {
    if (wipe && why !== 'left') continue;
    lives[id] = why === 'left' ? 0 : Math.max(0, (lives[id] ?? 0) - 1);
    if (lives[id] === 0) outOn[id] = game.round;
  }

  // Taking turns: a point for each answer that got through, and one to the
  // judge for each they caught. What the judge scores they still get if they
  // left during the reveal: the answer was theirs.
  const scores = { ...game.scores };
  if (turns) {
    for (const id of alive) if (!lost[id]) scores[id] = (scores[id] ?? 0) + 1;
    scores[game.judgeId] = (scores[game.judgeId] ?? 0) + caughtIn(lost).length;
  }

  const spent = { ...game.spent };
  for (const id of answererIds(game)) {
    const a = game.answers[id];
    if (a?.text) spent[id] = [...(spent[id] ?? []), { text: a.text, key: a.key, label: a.label }];
  }

  const line = {
    round: game.round,
    prompt: game.rung,
    judgeId: game.judgeId,
    judge: judge?.text ? { text: judge.text, label: judge.label, valid: judgeValid } : null,
    answers: Object.fromEntries(alive.map((id) => [id, {
      text: game.answers[id]?.text ?? '',
      label: game.answers[id]?.label ?? '',
      lost: lost[id] ?? null,
      table: game.answers[id]?.why === 'table',
    }])),
    wipe,
  };
  const standing = game.order.filter((id) => lives[id] > 0);
  // The runaway guard is for lives alone: a big table's turns can pass it, and
  // cutting them short would leave somebody a turn down.
  const over = turns ? nextTurn(game, activeIds) == null : standing.length <= 1 || game.round + 1 >= MAX_ROUNDS;
  return {
    patch: {
      phase: 'outcome',
      lives,
      outOn,
      scores,
      spent,
      log: [...game.log, line],
      result: { lost: wipe ? {} : lost, wipe, judgeValid, over },
    },
  };
}

/** On to the next round's prompt, or the results once the game is over. */
export function nextRound(game, activeIds = null) {
  if (game.phase !== 'outcome') return { patch: {} };
  if (game.result?.over) return { patch: { phase: 'finished' } };
  if (isTurns(game)) return toNextTurn(game, activeIds);
  return { patch: { ...roundReset(), round: game.round + 1, prevRung: game.rung } };
}

// The next judge's round. `round` is the place in `judges`, so a missed turn
// is a number the table never plays rather than a shift in everybody else's.
function toNextTurn(game, activeIds) {
  const round = nextTurn(game, activeIds);
  if (round == null) return { patch: { phase: 'finished' } };
  return { patch: { ...roundReset(), round, judgeId: game.judges[round], prevRung: game.rung ?? game.prevRung } };
}

/** Ends the game where it stands (the judge left, or too few dodgers are here). */
export function endGame(game) {
  if (game.phase === 'finished') return { patch: {} };
  return { patch: { phase: 'finished' } };
}

/**
 * Online: what an absence breaks, settled by any device. The judge gone ends
 * the game (a referee cannot be replaced mid-game without seeing what they
 * saw); fewer than two dodgers here ends it too. Otherwise an answer phase
 * that was waiting only on someone gone closes, and a reveal waiting only on
 * someone gone settles.
 *
 * Taking turns, a judge who goes before the reveal costs only their round: it
 * is skipped, with no points, and the next judge here takes over. Once their
 * answer is showing the round can still be settled without them. A table of
 * two has nobody to hide among, so that ends the game.
 */
export function settleIfComplete(game, activeIds) {
  if (!game || game.phase === 'finished') return { patch: {} };
  const turns = isTurns(game);
  const tooFew = turns
    ? game.order.filter((id) => activeIds.includes(id)).length < MIN_PLAYERS
    : !activeIds.includes(game.judgeId) || aliveIds(game, activeIds).length < 2;
  if (tooFew) {
    if (game.phase === 'outcome' && game.result?.over) return { patch: {} };
    return endGame(game);
  }
  if (turns && !activeIds.includes(game.judgeId) && !game.answers[game.judgeId]
    && (game.phase === 'prompt' || game.phase === 'answer')) return toNextTurn(game, activeIds);
  if (game.phase === 'answer' && everyonePublished(game, activeIds)) return closeAnswers(game, activeIds);
  if (game.phase === 'review' && reviewDone(game, activeIds)) return settleRound(game, activeIds);
  return { patch: {} };
}

// ── Standings ──────────────────────────────────────────────────────────────

/**
 * The dodgers ranked: still standing first (more lives higher), then by how
 * late they went out; a shared place where both tie. The judge is not ranked
 * — they referee, and history leaves them out (see the game's CLAUDE.md).
 * `{ ...player, lives, outOn, position, total }`, `total` the lives left, for
 * history's `fromRanked`.
 *
 * Taking turns, everybody by points (`total`), level where those are.
 */
export function standings(players, game) {
  if (isTurns(game)) {
    const byPoints = players
      .filter((p) => game.order.includes(p.id))
      .map((p) => ({ ...p, total: game.scores?.[p.id] ?? 0 }))
      .sort((a, b) => b.total - a.total);
    return byPoints.map((p) => ({ ...p, position: byPoints.findIndex((q) => q.total === p.total) + 1 }));
  }
  const dodgers = players.filter((p) => (game?.order ?? []).includes(p.id));
  const outOn = (id) => (game.lives?.[id] > 0 ? Infinity : game.outOn?.[id] ?? -1);
  const ranked = dodgers
    .map((p) => ({ ...p, lives: game.lives?.[p.id] ?? 0, outOn: outOn(p.id), total: game.lives?.[p.id] ?? 0 }))
    .sort((a, b) => (b.lives - a.lives) || (b.outOn - a.outOn));
  let position = 0;
  return ranked.map((p, i) => {
    const prev = ranked[i - 1];
    if (!prev || prev.lives !== p.lives || prev.outOn !== p.outOn) position = i + 1;
    return { ...p, position };
  });
}

/** Who won: the one dodger left standing, or — when the game ended early — everyone sharing first. */
export function winnersOf(players, game) {
  const ranked = standings(players, game);
  return ranked.filter((p) => p.position === 1);
}

// ── Awards ─────────────────────────────────────────────────────────────────

const quote = (s) => `“${s}”`;
const promptOf = (line, textOf) => textOf(line.prompt);

/**
 * The final card's superlatives, from the log. With one judge, dodgers only:
 * the judge referees, and awards land in achievements, which history leaves
 * them out of. Taking turns, everybody, without the ones about lives.
 *
 * Good: Untouchable (never lost a life, three rounds or more), Close shave
 * (the only one through a round that cost everyone else), Escape artist (got
 * through the most rounds in which the judge caught someone), Benefit of the
 * doubt (an answer the table let stand), Hanging by a thread (won on their
 * last life).
 * Roasts: Read like a book (caught by the judge the most, two or more), Great
 * minds (caught in the very first round), Blank stare (ran the clock out the
 * most), Déjà vu (gave an answer they had given before), First to fall (out
 * first).
 */
export function dodgeAwards(log = [], players = [], game = null, { textOf = (r) => r?.text ?? '' } = {}) {
  const byId = (id) => players.find((p) => p.id === id) ?? null;
  const lines = (log ?? []).filter(Boolean);
  const lostIn = (line, why) => Object.entries(line.answers ?? {}).filter(([, a]) => a.lost === why).map(([id]) => id);
  const out = [];

  // Untouchable: through the whole game without a scratch.
  if (game && !isTurns(game) && lines.length >= 3) {
    const clean = (game.order ?? []).filter((id) => (game.lives?.[id] ?? 0) === game.startLives);
    if (clean.length === 1) out.push(award('Untouchable', byId(clean[0]), `Never lost a life in ${times(lines.length, 'round')}`, { weight: 3 }));
  }

  // Close shave: everyone else lost a life, they did not.
  for (const line of [...lines].reverse()) {
    const ids = Object.keys(line.answers ?? {});
    if (ids.length < 3 || line.wipe) continue;
    const safe = ids.filter((id) => !line.answers[id].lost);
    if (safe.length === 1) {
      const a = line.answers[safe[0]];
      out.push(award('Close shave', byId(safe[0]), `The only one through ${quote(promptOf(line, textOf))}, with ${quote(a.label || a.text)}`, { weight: 2 }));
      break;
    }
  }

  // Escape artist: got through the most rounds in which the judge caught someone.
  const escapes = countIds(lines, (line) => (lostIn(line, 'caught').length ? Object.keys(line.answers).filter((id) => !line.answers[id].lost) : []));
  const escaper = clearLeader(escapes, { min: 2 });
  if (escaper) out.push(award('Escape artist', byId(escaper.id), `Slipped past the judge ${times(escaper.n)} when someone else didn't`));

  // Benefit of the doubt: an answer only the table could vouch for.
  for (const line of [...lines].reverse()) {
    const hit = Object.entries(line.answers ?? {}).find(([, a]) => a.table && !a.lost);
    if (hit) {
      out.push(award('Benefit of the doubt', byId(hit[0]), `The table let ${quote(hit[1].label || hit[1].text)} stand for ${quote(promptOf(line, textOf))}`));
      break;
    }
  }

  // Hanging by a thread: the winner, on their last life.
  if (game) {
    const standingIds = (game.order ?? []).filter((id) => (game.lives?.[id] ?? 0) > 0);
    if (standingIds.length === 1 && game.lives[standingIds[0]] === 1 && game.startLives > 1) {
      out.push(award('Hanging by a thread', byId(standingIds[0]), 'Won with one life to spare', { weight: 2 }));
    }
  }

  // Read like a book: caught by the judge the most.
  const caught = countIds(lines, (line) => lostIn(line, 'caught'));
  const book = clearLeader(caught, { min: 2 });
  if (book) out.push(award('Read like a book', byId(book.id), `Gave the judge's answer ${times(book.n)}`, { roast: true, weight: 2 }));

  // Great minds: caught on the very first prompt.
  const first = lines[0];
  if (first && first.round === 0 && !first.wipe) {
    const ids = lostIn(first, 'caught');
    if (ids.length === 1) {
      const a = first.answers[ids[0]];
      out.push(award('Great minds', byId(ids[0]), `Said ${quote(a.label || a.text)} in round one, and so did the judge`, { roast: true }));
    }
  }

  // Blank stare: ran the clock out the most.
  const blanks = countIds(lines, (line) => lostIn(line, 'blank'));
  const starer = clearLeader(blanks, { min: 1 });
  if (starer) out.push(award('Blank stare', byId(starer.id), `Let the clock run out ${times(starer.n)}`, { roast: true }));

  // Déjà vu: an answer they had already given.
  for (const line of lines) {
    const ids = lostIn(line, 'repeat');
    if (ids.length) {
      const a = line.answers[ids[0]];
      out.push(award('Déjà vu', byId(ids[0]), `Said ${quote(a.label || a.text)} again`, { roast: true }));
      break;
    }
  }

  // First to fall: out first, alone.
  if (game) {
    const outs = Object.entries(game.outOn ?? {});
    if (outs.length) {
      const firstRound = Math.min(...outs.map(([, r]) => r));
      const fell = outs.filter(([, r]) => r === firstRound).map(([id]) => id);
      if (fell.length === 1 && (game.order ?? []).length > 2) {
        out.push(award('First to fall', byId(fell[0]), `Out in round ${firstRound + 1}`, { roast: true }));
      }
    }
  }
  return out.filter(Boolean);
}

// ── Normalizing what RTDB hands back ───────────────────────────────────────

/** An RTDB list: an array, an object keyed by index, or nothing. */
export function listOf(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter((v) => v != null);
  if (typeof raw === 'object') {
    return Object.keys(raw)
      .filter((k) => Number.isInteger(Number(k)))
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => raw[k])
      .filter((v) => v != null);
  }
  return [];
}

const numberOr = (v, fallback) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : fallback);
const str = (v) => (typeof v === 'string' ? v : '');

export function normalizeRung(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const of = ['shows', 'characters', 'any'].includes(raw.of) ? raw.of : null;
  if (!of) return null;
  return {
    of,
    parts: listOf(raw.parts).filter((p) => p && typeof p === 'object' && p.t).map((p) => ({ t: str(p.t), k: str(p.k), l: str(p.l) })),
    text: typeof raw.text === 'string' && raw.text ? raw.text : null,
    ladder: numberOr(raw.ladder, 0),
    depth: numberOr(raw.depth, 0),
  };
}

function normalizeAnswer(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const votes = {};
  for (const [id, v] of Object.entries(raw.votes ?? {})) votes[id] = Boolean(v);
  return {
    text: str(raw.text),
    verdict: ['right', 'wrong', 'pending'].includes(raw.verdict) ? raw.verdict : 'pending',
    key: str(raw.key),
    label: str(raw.label),
    ...(raw.why ? { why: str(raw.why) } : {}),
    ...(raw.repeat ? { repeat: true } : {}),
    ...(Object.keys(votes).length || raw.verdict === 'pending' ? { votes } : {}),
  };
}

const flags = (raw) => Object.fromEntries(Object.entries(raw ?? {}).filter(([, v]) => v).map(([k]) => [k, true]));

export function normalizeGame(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const lives = {};
  for (const [id, n] of Object.entries(raw.lives ?? {})) lives[id] = numberOr(n, 0);
  const outOn = {};
  for (const [id, n] of Object.entries(raw.outOn ?? {})) outOn[id] = numberOr(n, 0);
  const answers = {};
  for (const [id, a] of Object.entries(raw.answers ?? {})) {
    const n = normalizeAnswer(a);
    if (n) answers[id] = n;
  }
  const spent = {};
  for (const [id, list] of Object.entries(raw.spent ?? {})) {
    spent[id] = listOf(list).map((s) => ({ text: str(s?.text), key: str(s?.key), label: str(s?.label) }));
  }
  const order = listOf(raw.order).filter((id) => typeof id === 'string');
  const turnsOf = listOf(raw.judges).filter((id) => typeof id === 'string');
  const scores = turnsOf.length ? Object.fromEntries(order.map((id) => [id, numberOr(raw.scores?.[id], 0)])) : {};
  const phases = ['prompt', 'answer', 'review', 'outcome', 'finished'];
  let phase = phases.includes(raw.phase) ? raw.phase : 'prompt';
  const rung = normalizeRung(raw.rung);
  if (!rung && (phase === 'answer' || phase === 'review')) phase = 'prompt';
  const r = raw.result;
  return {
    id: str(raw.id),
    judgeId: raw.judgeId ?? null,
    order,
    judges: turnsOf,
    scores,
    lives,
    startLives: numberOr(raw.startLives, 3),
    mode: Object.values(MODES).includes(raw.mode) ? raw.mode : MODES.LADDER,
    answerMs: numberOr(raw.answerMs, 30_000),
    round: numberOr(raw.round, 0),
    phase,
    rung,
    prevRung: normalizeRung(raw.prevRung),
    options: listOf(raw.options).map(normalizeRung).filter(Boolean),
    deadlineAt: numberOr(raw.deadlineAt, null),
    submitted: flags(raw.submitted),
    answers,
    fair: flags(raw.fair),
    spent,
    outOn,
    result: r && typeof r === 'object'
      ? {
        lost: Object.fromEntries(Object.entries(r.lost ?? {}).filter(([, v]) => REASONS[v])),
        wipe: Boolean(r.wipe), judgeValid: Boolean(r.judgeValid), over: Boolean(r.over),
      }
      : null,
    log: listOf(raw.log).filter((l) => l && typeof l === 'object').map((l) => ({
      round: numberOr(l.round, 0),
      prompt: normalizeRung(l.prompt),
      // Absent on a line from before judging could move.
      judgeId: l.judgeId ?? raw.judgeId ?? null,
      judge: l.judge && typeof l.judge === 'object'
        ? { text: str(l.judge.text), label: str(l.judge.label), valid: Boolean(l.judge.valid) }
        : null,
      answers: Object.fromEntries(Object.entries(l.answers ?? {}).map(([id, a]) => [id, {
        text: str(a?.text), label: str(a?.label), lost: REASONS[a?.lost] ? a.lost : null, table: Boolean(a?.table),
      }])),
      wipe: Boolean(l.wipe),
    })),
  };
}
