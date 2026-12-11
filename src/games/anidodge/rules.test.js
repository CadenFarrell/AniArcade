import { describe, expect, it } from 'vitest';
import * as rules from './rules';
import { openGame, pickJudge, RANDOM_JUDGE } from './deal';

const SHOWS = { of: 'shows', parts: [], text: null, ladder: 0, depth: 0 };
const right = (text, key = text.toLowerCase()) => ({ text, verdict: 'right', key, label: text });
const pending = (text) => ({ text, verdict: 'pending', key: `?${text.toLowerCase()}`, label: text });
const wrong = (text, why = 'not listed in that genre') => ({ text, verdict: 'wrong', key: text.toLowerCase(), label: text, why });

const apply = (g, { patch }) => ({ ...g, ...patch });

function newGame({ lives = 3, dodgers = ['a', 'b', 'c'], mode = rules.MODES.LADDER } = {}) {
  return rules.startGame({ id: 'g1', judgeId: 'j', dodgerIds: dodgers, lives, mode, answerMs: 30_000 });
}

// One round, locally: the rung, everyone's answer, the reveal (with `rulings`
// on pending answers), settled.
function playRound(g, answers, { rulings = {} } = {}) {
  let s = apply(g, rules.setRung(g, g.round, SHOWS));
  for (const [id, a] of Object.entries(answers)) s = apply(s, rules.submit(s, id, a));
  s = apply(s, rules.closeAnswers(s, null, { force: true }));
  for (const [id, accept] of Object.entries(rulings)) s = apply(s, rules.rule(s, null, id, accept));
  return apply(s, rules.settleRound(s, null, { force: true }));
}

describe('a round', () => {
  it('costs a caught dodger a life, and nobody else', () => {
    const g = playRound(newGame(), { j: right('Naruto'), a: right('Naruto'), b: right('Bleach'), c: right('One Piece') });
    expect(g.phase).toBe('outcome');
    expect(g.result.lost).toEqual({ a: 'caught' });
    expect(g.lives).toEqual({ a: 2, b: 3, c: 3 });
  });

  it('catches a partial name of the judge’s answer', () => {
    const g = playRound(newGame(), {
      j: right('Kakashi Hatake', 'kakashi hatake'), a: pending('Kakashi'), b: right('Bleach'), c: right('Gintama'),
    }, { rulings: { a: true } });
    expect(g.result.lost).toEqual({ a: 'caught' });
  });

  it('costs a blank, an unfit answer and a repeat a life each', () => {
    let g = playRound(newGame(), { j: right('Naruto'), a: right('Bleach'), b: right('Gintama'), c: right('Mushishi') });
    g = apply(g, rules.nextRound(g));
    g = playRound(g, { j: right('Monster'), a: right('Bleach'), b: wrong('Frieren'), c: { text: '' } });
    expect(g.result.lost).toEqual({ a: 'repeat', b: 'unfit', c: 'blank' });
  });

  it('lets the table rule a pending answer in or out', () => {
    const g = playRound(newGame(), {
      j: right('Naruto'), a: pending('Obscure One'), b: pending('Made Up'), c: right('Bleach'),
    }, { rulings: { a: true, b: false } });
    expect(g.result.lost).toEqual({ b: 'unfit' });
  });

  it('catches nobody when the table rejects the judge’s answer, or the judge passes', () => {
    let g = playRound(newGame(), { j: pending('Nope'), a: pending('Nope'), b: right('Bleach'), c: right('Gintama') }, { rulings: { j: false, a: true } });
    expect(g.result.lost).toEqual({});
    expect(g.result.judgeValid).toBe(false);
    g = playRound(newGame(), { j: { text: '' }, a: right('Naruto'), b: right('Bleach'), c: right('Gintama') });
    expect(g.result.lost).toEqual({});
  });

  it('does not count a round that would knock out everyone still in', () => {
    let g = playRound(newGame({ lives: 1 }), { j: right('Naruto'), a: right('Naruto'), b: { text: '' }, c: wrong('X') });
    expect(g.result.wipe).toBe(true);
    expect(g.lives).toEqual({ a: 1, b: 1, c: 1 });
    // But one survivor makes it count, and ends the game.
    g = apply(g, rules.nextRound(g));
    g = playRound(g, { j: right('Bleach'), a: right('Bleach'), b: right('Gintama'), c: { text: '' } });
    expect(g.result.wipe).toBe(false);
    expect(g.lives).toEqual({ a: 0, b: 1, c: 0 });
    expect(g.result.over).toBe(true);
    expect(apply(g, rules.nextRound(g)).phase).toBe('finished');
  });

  it('counts a round where everyone loses but some have lives to spare', () => {
    const g0 = newGame({ lives: 1 });
    const g = playRound({ ...g0, lives: { a: 2, b: 1, c: 1 } }, { j: right('Naruto'), a: right('Naruto'), b: right('Naruto'), c: right('Naruto') });
    expect(g.result.wipe).toBe(false);
    expect(g.lives).toEqual({ a: 1, b: 0, c: 0 });
    expect(g.result.over).toBe(true);
  });
});

describe('the judge', () => {
  it('cannot lock an answer the arcade knows is wrong, or one they gave before', () => {
    let g = newGame();
    g = apply(g, rules.setRung(g, 0, SHOWS));
    expect(rules.refusal(g, 'j', wrong('Frieren'))).toMatch(/doesn’t fit/);
    expect(rules.submit(g, 'j', wrong('Frieren')).patch).toEqual({});
    // A dodger may lock anything; it costs them at the reveal.
    expect(rules.refusal(g, 'a', wrong('Frieren'))).toBeNull();
    g = playRound(newGame(), { j: right('Naruto'), a: right('Bleach'), b: right('Gintama'), c: right('Monster') });
    g = apply(g, rules.nextRound(g));
    g = apply(g, rules.setRung(g, 1, SHOWS));
    expect(rules.refusal(g, 'j', right('naruto'))).toMatch(/earlier round/);
  });

  it('picks or writes the prompt in those modes, and only the judge may', () => {
    let g = newGame({ mode: rules.MODES.PICK });
    g = apply(g, rules.offerOptions(g, 0, [SHOWS, { ...SHOWS, of: 'characters' }]));
    expect(rules.pickOption(g, 'a', 1).patch).toEqual({});
    g = apply(g, rules.pickOption(g, 'j', 1, 1000));
    expect(g.phase).toBe('answer');
    expect(g.rung.of).toBe('characters');
    expect(g.deadlineAt).toBe(31_000);

    let w = newGame({ mode: rules.MODES.WRITE });
    expect(rules.writePrompt(w, 'j', 'no').patch).toEqual({});
    w = apply(w, rules.writePrompt(w, 'j', 'Anime with a talking cat'));
    expect(w.rung).toMatchObject({ of: 'any', text: 'Anime with a talking cat' });
  });
});

describe('online', () => {
  it('holds answers back until everyone is in, then closes once all are published', () => {
    let g = newGame();
    g = apply(g, rules.setRung(g, 0, SHOWS, 0));
    for (const id of ['j', 'a', 'b']) g = apply(g, rules.markSubmitted(g, id, 100));
    expect(rules.everyoneSubmitted(g)).toBe(false);
    // Nothing published before everyone is in — publishing is the hook's call,
    // but a publish for someone who never locked is refused.
    expect(rules.publishAnswer(g, 'c', right('X')).patch).toEqual({});
    g = apply(g, rules.markSubmitted(g, 'c', 200));
    expect(rules.everyoneSubmitted(g)).toBe(true);
    for (const id of ['j', 'a', 'b', 'c']) g = apply(g, rules.publishAnswer(g, id, right(`Show ${id}`)));
    expect(rules.closeAnswers(g).patch.phase).toBe('review');
  });

  it('refuses a lock after the deadline', () => {
    let g = newGame();
    g = apply(g, rules.setRung(g, 0, SHOWS, 0));
    expect(rules.markSubmitted(g, 'a', 30_000 + rules.ANSWER_GRACE_MS + 1).patch).toEqual({});
  });

  it('decides a pending answer by majority, never by its owner', () => {
    let g = newGame();
    g = apply(g, rules.setRung(g, 0, SHOWS, 0));
    for (const id of ['j', 'a', 'b', 'c']) g = apply(g, rules.markSubmitted(g, id, 1));
    g = apply(g, rules.publishAnswer(g, 'j', right('Naruto')));
    g = apply(g, rules.publishAnswer(g, 'a', pending('Odd One')));
    g = apply(g, rules.publishAnswer(g, 'b', right('Bleach')));
    g = apply(g, rules.publishAnswer(g, 'c', wrong('Frieren')));
    g = apply(g, rules.closeAnswers(g));
    expect(rules.rule(g, 'a', 'a', true, null, { vote: true }).patch).toEqual({});
    g = apply(g, rules.rule(g, 'j', 'a', false, null, { vote: true }));
    expect(g.answers.a.verdict).toBe('pending');
    g = apply(g, rules.rule(g, 'b', 'a', true, null, { vote: true }));
    // Judges for a: j, b, c. One yes of three is not half.
    expect(g.answers.a.verdict).toBe('pending');
    g = apply(g, rules.rule(g, 'c', 'a', true, null, { vote: true }));
    expect(g.answers.a.verdict).toBe('right');
    // c's arcade "wrong" holds the reveal until c challenges or takes it.
    expect(rules.reviewDone(g)).toBe(false);
    g = apply(g, rules.acceptWrong(g, 'c'));
    expect(rules.reviewDone(g)).toBe(true);
  });

  it('ends the game when the judge leaves, or too few dodgers are here', () => {
    const g = apply(newGame(), rules.setRung(newGame(), 0, SHOWS, 0));
    expect(rules.settleIfComplete(g, ['a', 'b', 'c']).patch.phase).toBe('finished');
    expect(rules.settleIfComplete(g, ['j', 'a']).patch.phase).toBe('finished');
    expect(rules.settleIfComplete(g, ['j', 'a', 'b']).patch).toEqual({});
  });

  it('closes an answer phase waiting only on someone who left, who is then out', () => {
    let g = newGame({ dodgers: ['a', 'b', 'c', 'd'] });
    g = apply(g, rules.setRung(g, 0, SHOWS, 0));
    for (const id of ['j', 'a', 'b', 'c']) {
      g = apply(g, rules.markSubmitted(g, id, 1));
      g = apply(g, rules.publishAnswer(g, id, right(`Show ${id}`)));
    }
    const active = ['j', 'a', 'b', 'c'];
    g = apply(g, rules.settleIfComplete(g, active));
    expect(g.phase).toBe('review');
    g = apply(g, rules.settleIfComplete(g, active));
    expect(g.phase).toBe('outcome');
    expect(g.result.lost).toEqual({ d: 'left' });
    expect(g.lives.d).toBe(0);
  });
});

describe('standings, awards and the start', () => {
  const players = ['j', 'a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase() }));

  it('ranks the dodgers by survival and leaves the judge out', () => {
    let g = playRound(newGame({ lives: 1 }), { j: right('Naruto'), a: right('Naruto'), b: right('Bleach'), c: right('Gintama') });
    g = apply(g, rules.nextRound(g));
    g = playRound(g, { j: right('Monster'), b: right('Monster'), c: right('Mushishi') });
    const ranked = rules.standings(players, g);
    expect(ranked.map((p) => [p.id, p.position])).toEqual([['c', 1], ['b', 2], ['a', 3]]);
    expect(rules.winnersOf(players, g).map((p) => p.id)).toEqual(['c']);
  });

  it('awards from the log, and every title is one of the ten', () => {
    let g = playRound(newGame(), { j: right('Naruto'), a: right('Naruto'), b: right('Bleach'), c: { text: '' } });
    for (let r = 0; r < 4; r += 1) {
      g = apply(g, rules.nextRound(g));
      if (g.phase === 'finished') break;
      g = playRound(g, { j: right(`J${r}`), a: right(`J${r}`), b: right(`B${r}`), c: right(`C${r}`) });
    }
    const awards = rules.dodgeAwards(g.log, players, g);
    const titles = awards.map((x) => x.title);
    expect(titles).toContain('Great minds');
    expect(titles).toContain('Read like a book');
    expect(titles).toContain('Blank stare');
    expect(awards.every((x) => x.player && x.detail && !/undefined/.test(x.detail))).toBe(true);
  });

  it('picks the judge asked for, or someone at random', () => {
    expect(pickJudge(players, 'b')).toBe('b');
    expect(pickJudge(players, 'nobody', () => 0)).toBe('j');
    expect(pickJudge(players, RANDOM_JUDGE, () => 0.99)).toBe('c');
    const g = openGame(players, { lives: 2, seconds: 20, prompts: 'pick' }, 'a', () => 0.5);
    expect(g).toMatchObject({ judgeId: 'a', order: ['j', 'b', 'c'], startLives: 2, mode: 'pick', answerMs: 20_000 });
  });
});

describe('normalizeGame', () => {
  it('survives the trip through RTDB, which drops empty objects and lists', () => {
    let g = playRound(newGame(), { j: right('Naruto'), a: pending('Naruto'), b: right('Bleach'), c: right('Gintama') }, { rulings: { a: true } });
    g = apply(g, rules.nextRound(g));
    const stripped = JSON.parse(JSON.stringify(g, (_k, v) => {
      if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0) return undefined;
      if (Array.isArray(v) && v.length === 0) return undefined;
      return v === null ? undefined : v;
    }));
    const back = rules.normalizeGame(stripped);
    expect(back.lives).toEqual(g.lives);
    expect(back.spent).toEqual(g.spent);
    expect(back.log).toEqual(g.log);
    expect(back.submitted).toEqual({});
    expect(back.answers).toEqual({});
    expect(back.phase).toBe('prompt');
    expect(back.prevRung).toEqual(g.prevRung);
  });
});
