import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  getNextPlayerIndex, firstActiveIndex, roundComplete, revealDone,
  skipDepartedAssignment, skipDepartedTurn, turnComplete, correctGuess, wrongGuess, newRound,
  turnsLeft, giveUp, everyoneUnsure, matchAwards, LAST_STANDING_TURNS, startGame, applyRoundScores, correctAnswer,
} from './rules';

const player = (id) => ({ id, name: id });
const PLAYERS = [player('ana'), player('ben'), player('cleo'), player('dev')];
const lock = (id, turnsUsed = 1, position = 1) => ({ playerId: id, name: id, position, points: 3, turnsUsed });

const stateWith = (overrides = {}) => ({
  gameSession: { players: PLAYERS, settings: { pointsPerPosition: [3, 2, 1, 0] } },
  assignmentIndex: 0,
  currentPlayerIndex: 0,
  lockedPositions: [],
  questionLogs: {},
  turnCounts: {},
  roundNumber: 1,
  totalScores: {},
  ...overrides,
});

const entry = (type = 'question') => ({ id: 'log1', type, text: 'is she tall?' });

describe('getNextPlayerIndex', () => {
  it('steps over players who have left as well as those already locked', () => {
    // ben left, cleo is already placed — so the turn after ana goes to dev.
    expect(getNextPlayerIndex(PLAYERS, 0, [lock('cleo')], ['ben'])).toBe(3);
  });

  it('is unchanged when no skip list is given, so local play is unaffected', () => {
    expect(getNextPlayerIndex(PLAYERS, 0, [])).toBe(1);
    expect(getNextPlayerIndex(PLAYERS, 3, [])).toBe(0); // wraparound
  });

  it('wraps back to the player who is still going', () => {
    expect(getNextPlayerIndex(PLAYERS, 2, [lock('dev')], ['ben', 'cleo'])).toBe(0);
  });

  it('returns -1 when nobody is left to take a turn', () => {
    expect(getNextPlayerIndex(PLAYERS, 0, [lock('ana')], ['ben', 'cleo', 'dev'])).toBe(-1);
  });
});

describe('firstActiveIndex', () => {
  it('skips leading departed players so the opening turn goes to someone real', () => {
    expect(firstActiveIndex(PLAYERS, ['ana', 'ben'])).toBe(2);
    expect(firstActiveIndex(PLAYERS, [])).toBe(0);
  });

  it('falls back to 0 rather than -1 when everyone has gone', () => {
    expect(firstActiveIndex(PLAYERS, ['ana', 'ben', 'cleo', 'dev'])).toBe(0);
  });
});

describe('roundComplete', () => {
  it('ends the round once everyone still here has been placed', () => {
    // cleo and dev left; ana and ben are both locked, so nothing is outstanding.
    const locked = [lock('ana'), lock('ben')];
    expect(roundComplete(locked, [PLAYERS[0], PLAYERS[1]])).toBe(true);
  });

  it('keeps the round open while an active player is unplaced', () => {
    expect(roundComplete([lock('ana')], [PLAYERS[0], PLAYERS[1]])).toBe(false);
  });

  it('does not declare an empty room complete', () => {
    expect(roundComplete([], [])).toBe(false);
  });
});

describe('revealDone', () => {
  it('moves to the next assignee normally', () => {
    const { patch, next } = revealDone(stateWith({ assignmentIndex: 0 }));
    expect(next).toBe('assignment');
    expect(patch.assignmentIndex).toBe(1);
  });

  it('skips over assignees who have left', () => {
    const { patch, next } = revealDone(stateWith({ assignmentIndex: 0 }), ['ben', 'cleo']);
    expect(next).toBe('assignment');
    expect(patch.assignmentIndex).toBe(3);
  });

  it('starts the game on the first player still here, not blindly on index 0', () => {
    const { patch, next } = revealDone(stateWith({ assignmentIndex: 3 }), ['ana']);
    expect(next).toBe('game');
    expect(patch.currentPlayerIndex).toBe(1);
  });
});

describe('skipDepartedAssignment', () => {
  it('does nothing while the assignee is still here', () => {
    expect(skipDepartedAssignment(stateWith({ assignmentIndex: 1 }), ['dev']).next).toBe(null);
  });

  it('jumps to the next assignee who is still here', () => {
    const { patch, next } = skipDepartedAssignment(stateWith({ assignmentIndex: 1 }), ['ben', 'cleo']);
    expect(next).toBe('assignment');
    expect(patch.assignmentIndex).toBe(3);
  });

  it('drops into the game when nobody is left to assign', () => {
    const { patch, next } = skipDepartedAssignment(stateWith({ assignmentIndex: 2 }), ['cleo', 'dev']);
    expect(next).toBe('game');
    expect(patch.currentPlayerIndex).toBe(0);
  });
});

describe('skipDepartedTurn', () => {
  it('does nothing while the guesser is still here', () => {
    expect(skipDepartedTurn(stateWith({ currentPlayerIndex: 0 }), ['ben']).patch).toEqual({});
  });

  it('passes the turn on and drops whatever they left hanging', () => {
    const { patch } = skipDepartedTurn(stateWith({ currentPlayerIndex: 1 }), ['ben']);
    expect(patch.currentPlayerIndex).toBe(2);
    expect(patch.turnState).toEqual({ pendingAction: null });
  });

  it('leaves the turn alone when there is nobody to pass it to', () => {
    // ana is locked, everyone but the departed ben is gone — no valid successor.
    const state = stateWith({ currentPlayerIndex: 1, lockedPositions: [lock('ana')] });
    expect(skipDepartedTurn(state, ['ben', 'cleo', 'dev']).patch).toEqual({});
  });
});

describe('turn advancement with departures', () => {
  it('turnComplete hands the next turn to someone who can actually take it', () => {
    const { patch } = turnComplete(stateWith({ currentPlayerIndex: 0 }), entry(), ['ben']);
    expect(patch.currentPlayerIndex).toBe(2);
    expect(patch.turnCounts.ana).toBe(1);
  });

  it('turnComplete leaves the index alone when everyone else has gone', () => {
    const state = stateWith({ currentPlayerIndex: 0, lockedPositions: [lock('ana')] });
    const { patch } = turnComplete(state, entry(), ['ben', 'cleo', 'dev']);
    expect(patch.currentPlayerIndex).toBeUndefined();
    expect(patch.turnCounts.ana).toBe(1);
  });

  it('wrongGuess skips departed players too', () => {
    const { patch } = wrongGuess(stateWith({ currentPlayerIndex: 0 }), entry('guess'), ['ben', 'cleo']);
    expect(patch.currentPlayerIndex).toBe(3);
  });

  it('correctGuess locks the winner and skips departed players for the next turn', () => {
    const { patch } = correctGuess(stateWith({ currentPlayerIndex: 0 }), entry('guess'), ['ben']);
    expect(patch.lockedPositions).toHaveLength(1);
    expect(patch.lockedPositions[0].playerId).toBe('ana');
    expect(patch.currentPlayerIndex).toBe(2);
  });

  it('correctGuess omits the index when that was the last player standing', () => {
    const state = stateWith({ currentPlayerIndex: 0 });
    const { patch } = correctGuess(state, entry('guess'), ['ben', 'cleo', 'dev']);
    expect(patch.currentPlayerIndex).toBeUndefined();
  });
});

describe('newRound', () => {
  it('opens the next round on a player who is still here', () => {
    const { patch, next } = newRound(stateWith({ roundNumber: 2 }), ['ana', 'ben']);
    expect(next).toBe('assignment');
    expect(patch.assignmentIndex).toBe(2);
    expect(patch.currentPlayerIndex).toBe(2);
    expect(patch.roundNumber).toBe(3);
  });

  it('still starts at zero for local play', () => {
    const { patch } = newRound(stateWith({ roundNumber: 1 }));
    expect(patch.assignmentIndex).toBe(0);
    expect(patch.currentPlayerIndex).toBe(0);
  });
});

describe('the solve shows who you were', () => {
  it('carries the character on the lock', () => {
    const { lastLocked } = correctGuess(stateWith(), entry('guess'), [], { name: 'Levi', series: 'AoT', imageUrl: 'x.jpg', role: 'MAIN' });
    expect(lastLocked.character).toEqual({ name: 'Levi', series: 'AoT', imageUrl: 'x.jpg' });
  });
});

describe('final chances', () => {
  // ana, ben and cleo have solved; dev is the last one guessing.
  const lastOneLeft = (devTurns) => stateWith({
    currentPlayerIndex: 3,
    lockedPositions: [lock('ana', 2, 1), lock('ben', 4, 2), lock('cleo', 5, 3)],
    turnCounts: { dev: devTurns },
  });

  it('only applies once exactly one player is still guessing', () => {
    expect(turnsLeft(stateWith())).toBeNull();
    expect(turnsLeft(lastOneLeft(0))).toBe(5 + LAST_STANDING_TURNS);
    expect(turnsLeft(lastOneLeft(6))).toBe(5 + LAST_STANDING_TURNS - 6);
  });

  it('locks the last player out, unsolved, on their final turn', () => {
    const allowed = 5 + LAST_STANDING_TURNS;
    const res = turnComplete(lastOneLeft(allowed - 1), entry(), [], { name: 'Mikasa' });
    expect(res.next).toBe('correctGuess');
    expect(res.lastLocked).toMatchObject({ playerId: 'dev', unsolved: true, points: 0, position: null });
    expect(res.lastLocked.character.name).toBe('Mikasa');
    expect(res.patch.lockedPositions).toHaveLength(4);
    // One turn earlier, the round goes on.
    expect(wrongGuess(lastOneLeft(allowed - 2), entry('guess')).next).toBeUndefined();
  });

  it('a give-up locks the player out at any point, and places ignore it', () => {
    const res = giveUp(stateWith({ currentPlayerIndex: 1, turnCounts: { ben: 3 } }));
    expect(res.lastLocked).toMatchObject({ playerId: 'ben', unsolved: true, turnsUsed: 3 });
    // ana then solves in 5 turns: the unsolved ben (3 turns) does not push her down.
    const after = stateWith({ lockedPositions: res.patch.lockedPositions, turnCounts: { ana: 4 } });
    expect(correctGuess(after, entry('guess')).lastLocked.position).toBe(1);
  });
});

describe('everyoneUnsure', () => {
  const q = (unsure) => ({ kind: 'question', askedBy: 'a', resolved: false, unsure });
  it('needs every answerer still here, and never the asker', () => {
    expect(everyoneUnsure(q({ b: true }), ['a', 'b', 'c'])).toBe(false);
    expect(everyoneUnsure(q({ b: true, c: true }), ['a', 'b', 'c'])).toBe(true);
    // c left: b's word is enough.
    expect(everyoneUnsure(q({ b: true }), ['a', 'b'])).toBe(true);
  });
  it('is false with nobody to answer, no question, a guess, or one already answered', () => {
    expect(everyoneUnsure(q(undefined), ['a', 'b'])).toBe(false);
    expect(everyoneUnsure(q({ b: true }), ['a'])).toBe(false);
    expect(everyoneUnsure(null, ['a', 'b'])).toBe(false);
    expect(everyoneUnsure({ ...q({ b: true }), kind: 'guess' }, ['a', 'b'])).toBe(false);
    expect(everyoneUnsure({ ...q({ b: true }), resolved: true }, ['a', 'b'])).toBe(false);
  });
});

describe('matchAwards', () => {
  const stat = (l, extra) => ({ ...l, character: { name: `${l.playerId}-char` }, ...extra });
  const titles = (rounds) => Object.fromEntries(matchAwards(rounds, PLAYERS).map((a) => [a.title, [a.player.id, a.detail]]));
  const out = (id, turns, extra = {}) => stat({ ...lock(id, turns, null), unsolved: true }, extra);

  it('names the sharpest solve, and drops a tie for it', () => {
    expect(titles([[stat(lock('ana', 2, 1)), stat(lock('ben', 5, 2))]]).Sharpest).toEqual(['ana', 'Worked out ana-char in 2 turns']);
    expect(titles([[lock('ana', 2, 1), lock('ben', 2, 1)]]).Sharpest).toBeUndefined();
  });

  it('names the lucky shot, the cold read and the sole survivor', () => {
    const r1 = [
      stat(lock('ana', 2, 1), { questions: 1, noes: 1, wrongGuesses: 0 }),
      stat(lock('ben', 6, 2), { questions: 5, noes: 0, wrongGuesses: 0 }),
    ];
    const r2 = [stat(lock('cleo', 4, 1), { questions: 3, noes: 1 }), out('dev', 9)];
    const t = titles([r1, r2]);
    expect(t['Lucky shot']).toEqual(['ana', 'Got ana-char after 1 question']);
    expect(t['Cold read']).toEqual(['ben', '5 questions, not one No, then ben-char']);
    expect(t['Sole survivor']).toEqual(['cleo', 'The only one to work it out, as cleo-char']);
  });

  it('names a clean slate only for every round solved without a wrong guess', () => {
    const r = (anaWrong) => [stat(lock('ana', 3, 1), { wrongGuesses: anaWrong }), stat(lock('ben', 4, 2), { wrongGuesses: 1 })];
    expect(titles([r(0), r(0)])['Clean slate']).toEqual(['ana', 'Solved all 2 rounds without a wrong guess']);
    expect(titles([r(0), r(1)])['Clean slate']).toBeUndefined();
  });

  it('roasts the slow burner, the mistaken identity and the interrogator', () => {
    const r1 = [
      stat(lock('ana', 2, 1), { questions: 1, wrongGuesses: 0 }),
      stat(lock('ben', 12, 2), { questions: 6, wrongGuesses: 3, wrongText: 'Sasuke' }),
      stat(lock('cleo', 7, 3), { questions: 6, wrongGuesses: 0 }),
    ];
    const r2 = [stat(lock('cleo', 3, 1), { questions: 2, wrongGuesses: 1 }), stat(lock('ben', 9, 2), { questions: 5, wrongGuesses: 1 })];
    const t = titles([r1, r2]);
    expect(t['Slow burner']).toEqual(['ben', '12 turns to find out they were ben-char']);
    expect(t['Mistaken identity']).toEqual(['ben', 'Guessed Sasuke, but they were ben-char']);
    expect(t['The interrogator']).toEqual(['ben', 'Asked 11 questions']);
  });

  it('tells a give-up from running out of chances', () => {
    const r1 = [lock('ana', 2, 1), out('ben', 4, { gaveUp: true })];
    const r2 = [lock('ana', 3, 1), out('cleo', 9)];
    const t = titles([r1, r2]);
    expect(t['Rage quit']).toEqual(['ben', 'Gave up as ben-char']);
    expect(t['Identity crisis']).toEqual(['cleo', 'Never worked out they were cleo-char']);
  });

  it('skips the count awards on locks from before the counts existed', () => {
    const t = titles([[lock('ana', 2, 1), lock('ben', 5, 2)]]);
    for (const title of ['Lucky shot', 'Cold read', 'The interrogator', 'Mistaken identity', 'Slow burner']) expect(t[title]).toBeUndefined();
  });

  it('stamps the round’s question counts and last wrong guess on every lock', () => {
    const logs = {
      ana: [{ type: 'guess', correct: false, text: 'Rem' }, { type: 'question', answer: 'No' }, { type: 'timer' }, { type: 'question', answer: 'Yes' }],
    };
    const state = {
      gameSession: { players: PLAYERS, settings: { pointsPerPosition: [3, 2, 1] } },
      currentPlayerIndex: 0, lockedPositions: [], questionLogs: logs, turnCounts: { ana: 4 }, peekedPlayers: [],
    };
    expect(correctGuess(state, { type: 'guess', correct: true }).lastLocked)
      .toMatchObject({ questions: 2, noes: 1, wrongGuesses: 1, wrongText: 'Rem' });
    expect(giveUp(state).lastLocked).toMatchObject({ questions: 2, wrongGuesses: 1, gaveUp: true });
  });
});

// Property tests (fast-check): instead of hand-picked tables, play thousands of
// random rounds — any table size, anyone departed, any points table, any run of
// questions / wrong guesses / solves / give-ups — and check the rules the design
// notes promise after every single move. A failure prints the smallest table
// and move list that breaks it, which a hand-written case can be built from.
describe('a whole round, played at random', () => {
  const MOVES = {
    question: (s, skip) => turnComplete(s, { id: 'q', type: 'question', text: 'q?', answer: 'No' }, skip),
    wrong: (s, skip) => wrongGuess(s, { id: 'w', type: 'guess', correct: false, text: 'Rem' }, skip),
    correct: (s, skip) => correctGuess(s, { id: 'c', type: 'guess', correct: true, text: 'Emilia' }, skip),
    giveUp: (s, skip) => giveUp(s, skip),
  };

  // 2–6 seats, any of them gone (at least one still here), a points table of
  // any length, and up to 80 moves. Rarer give-ups, as at a real table.
  const round = fc.integer({ min: 2, max: 6 }).chain((n) => {
    const players = Array.from({ length: n }, (_, i) => player(`p${i}`));
    return fc.record({
      players: fc.constant(players),
      skipIds: fc.subarray(players.map((p) => p.id), { maxLength: n - 1 }),
      pointsPerPosition: fc.array(fc.nat(10), { minLength: 1, maxLength: 6 }),
      moves: fc.array(
        fc.oneof(
          { arbitrary: fc.constantFrom('question', 'wrong', 'correct'), weight: 10 },
          { arbitrary: fc.constant('giveUp'), weight: 1 },
        ),
        { maxLength: 80 },
      ),
    });
  });

  // Plays the moves in order until the round is over, calling `check` with the
  // state after each one.
  function play({ players, skipIds, pointsPerPosition, moves }, check) {
    const here = players.filter((p) => !skipIds.includes(p.id));
    let state = {
      ...startGame({ players, settings: { pointsPerPosition } }),
      currentPlayerIndex: firstActiveIndex(players, skipIds),
    };
    for (const move of moves) {
      if (roundComplete(state.lockedPositions, here)) break;
      state = { ...state, ...MOVES[move](state, skipIds).patch };
      check(state, here);
    }
    return state;
  }

  it('never hands the turn to someone who left or is already locked', () => {
    fc.assert(fc.property(round, (r) => {
      play(r, (state, here) => {
        if (roundComplete(state.lockedPositions, here)) return;
        const current = r.players[state.currentPlayerIndex];
        expect(current).toBeDefined();
        expect(r.skipIds).not.toContain(current.id);
        expect(state.lockedPositions.map((lp) => lp.playerId)).not.toContain(current.id);
      });
    }));
  });

  it('locks each player at most once, and never anyone who left', () => {
    fc.assert(fc.property(round, (r) => {
      const { lockedPositions } = play(r, () => {});
      const ids = lockedPositions.map((lp) => lp.playerId);
      expect(new Set(ids).size).toBe(ids.length);
      ids.forEach((id) => expect(r.skipIds).not.toContain(id));
    }));
  });

  it('places by turns taken: fewer turns place higher, equal turns share a place', () => {
    fc.assert(fc.property(round, (r) => {
      const solved = play(r, () => {}).lockedPositions.filter((lp) => !lp.unsolved);
      for (const a of solved) {
        for (const b of solved) {
          if (a.turnsUsed < b.turnsUsed) expect(a.position).toBeLessThan(b.position);
          if (a.turnsUsed === b.turnsUsed) expect(a.position).toBe(b.position);
        }
      }
    }));
  });

  it('pays a solve from the points table, and an unsolved lock nothing', () => {
    fc.assert(fc.property(round, (r) => {
      const table = r.pointsPerPosition;
      for (const lp of play(r, () => {}).lockedPositions) {
        if (lp.unsolved) {
          expect(lp.points).toBe(0);
          expect(lp.position).toBeNull();
        } else {
          expect(lp.points).toBe(table[Math.min(lp.position - 1, table.length - 1)]);
        }
      }
    }));
  });

  it('runs final chances out only after the slowest solve plus LAST_STANDING_TURNS', () => {
    fc.assert(fc.property(round, (r) => {
      play(r, (state) => {
        expect(turnsLeft(state, r.skipIds) ?? 0).toBeGreaterThanOrEqual(0);
      });
      const { lockedPositions } = play(r, () => {});
      const slowest = Math.max(0, ...lockedPositions.filter((lp) => !lp.unsolved).map((lp) => lp.turnsUsed));
      lockedPositions
        .filter((lp) => lp.unsolved && !lp.gaveUp)
        .forEach((lp) => expect(lp.turnsUsed).toBeGreaterThanOrEqual(slowest + LAST_STANDING_TURNS));
    }), { numRuns: 500 }); // a run-out is rare (about 1 round in 40), so look harder
  });

  it('banks exactly the round’s points onto the running totals', () => {
    fc.assert(fc.property(round, fc.dictionary(fc.constantFrom('p0', 'p1', 'p9'), fc.nat(50)), (r, before) => {
      const { lockedPositions } = play(r, () => {});
      const frozen = { ...before };
      const after = applyRoundScores(before, lockedPositions);
      const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
      expect(sum(after)).toBe(sum(before) + lockedPositions.reduce((a, lp) => a + lp.points, 0));
      expect(before).toEqual(frozen); // a fresh object, never the caller's
    }));
  });
});

describe('correctAnswer', () => {
  const log = [{ id: 'b', type: 'guess', correct: false }, { id: 'a', type: 'question', text: 'Tall?', answer: 'Yes' }];

  it('sets the answer on that question alone, however often it is pressed', () => {
    const once = correctAnswer(log, 'a', 'No');
    expect(once.map((e) => e.answer)).toEqual([undefined, 'No']);
    expect(correctAnswer(once, 'a', 'No')).toEqual(once);
    expect(log[1].answer).toBe('Yes');
  });

  it('takes the index-keyed shape RTDB can hand back, and leaves a guess alone', () => {
    expect(correctAnswer({ 0: log[0], 1: log[1] }, 'a', 'No')[1].answer).toBe('No');
    expect(correctAnswer(log, 'b', 'No')).toEqual(log);
  });
});
