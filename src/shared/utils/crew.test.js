import { describe, expect, it } from 'vitest';
import {
  CREW_CODE_RE, OUTBOX_MAX, cleanCrewName, crewLinesForGame, crewStandings, defaultCrewName, dropStale,
  firstMonth, generateCrewCode, lineKey, normalizeCrew, normalizeCrews, normalizeOutbox,
  queueCrewLines, undoableGames, LATE_MAX_MS, UNDO_MS,
} from './crew';
import { monthRange, shiftMonth } from './months';

const table = [{ id: 'a', name: 'Aki' }, { id: 'b', name: 'Bo' }, { id: 'c', name: 'Cy' }];
const AT = new Date(2026, 11, 10, 20).getTime();

describe('crewLinesForGame', () => {
  it('gives each recorded player a point per player finished above', () => {
    const lines = crewLinesForGame({
      game: 'aniquiz', table, winnerIds: ['a'], places: { a: 1, b: 2, c: 3 }, forIds: ['a', 'b', 'c'], at: AT,
    });
    expect(lines).toEqual([
      { at: AT, game: 'aniquiz', name: 'Aki', pts: 2, size: 3, won: true },
      { at: AT, game: 'aniquiz', name: 'Bo', pts: 1, size: 3, won: false },
      { at: AT, game: 'aniquiz', name: 'Cy', pts: 0, size: 3, won: false },
    ]);
  });

  it('posts only the players this device recorded (online: its own)', () => {
    const lines = crewLinesForGame({ game: 'aniquiz', table, winnerIds: ['a'], forIds: ['b'], at: AT });
    expect(lines.map((l) => l.name)).toEqual(['Bo']);
  });

  it('posts nothing for a game that ranks nobody, or a table of one', () => {
    expect(crewLinesForGame({ game: 'anirank', table, winnerIds: [], forIds: ['a'], at: AT })).toEqual([]);
    expect(crewLinesForGame({ game: 'aniquiz', table: [table[0]], winnerIds: ['a'], forIds: ['a'], at: AT })).toEqual([]);
  });

  it('gives every winner of a team game the losers', () => {
    const lines = crewLinesForGame({ game: 'aniturf', table, winnerIds: ['a', 'b'], forIds: ['a', 'b', 'c'], at: AT });
    expect(lines.map((l) => [l.name, l.pts, l.won])).toEqual([['Aki', 1, true], ['Bo', 1, true], ['Cy', 0, false]]);
  });
});

describe('crewStandings', () => {
  const line = (name, pts, at = AT, won = false) => ({ at, game: 'aniquiz', name, pts, size: 4, won });

  it('sums points, games and wins per folded name, under the latest spelling', () => {
    const rows = crewStandings([line('aki', 2, AT - 1, true), line('Aki', 3, AT, true), line('Bo', 1)]);
    expect(rows).toEqual([
      { id: 'aki', name: 'Aki', total: 5, played: 2, wins: 2, position: 1 },
      { id: 'bo', name: 'Bo', total: 1, played: 1, wins: 0, position: 2 },
    ]);
  });

  it('shares a place on a tie', () => {
    const rows = crewStandings([line('Aki', 2), line('Bo', 2), line('Cy', 0)]);
    expect(rows.map((r) => r.position)).toEqual([1, 1, 3]);
  });

  it('counts only lines inside the window', () => {
    const dec = monthRange(AT);
    const nov = new Date(2026, 10, 30, 23, 59).getTime();
    const rows = crewStandings([line('Aki', 2, nov), line('Bo', 1, AT)], dec);
    expect(rows.map((r) => r.name)).toEqual(['Bo']);
    expect(crewStandings([line('Aki', 2, nov), line('Bo', 1, AT)])).toHaveLength(2);
  });
});

describe('undoableGames', () => {
  const line = (key, name, over = {}) => ({ key, at: AT, game: 'aniquiz', name, pts: 1, size: 3, won: false, by: 'me', ...over });

  it('puts a game’s lines back together, newest game first', () => {
    const games = undoableGames([
      line('k1', 'Aki'), line('k2', 'Bo'), line('k3', 'Aki', { at: AT + 5000, game: 'anirank' }),
    ], 'me', AT + 6000);
    expect(games).toEqual([
      { at: AT + 5000, game: 'anirank', names: ['Aki'], keys: ['k3'] },
      { at: AT, game: 'aniquiz', names: ['Aki', 'Bo'], keys: ['k1', 'k2'] },
    ]);
  });

  it('leaves out other devices’ lines, lines from before undo, and anything past the hour', () => {
    const lines = [line('k1', 'Aki', { by: 'them' }), line('k2', 'Bo', { by: undefined }), line('k3', 'Cy')];
    expect(undoableGames(lines, 'me', AT + UNDO_MS - 1).map((g) => g.keys)).toEqual([['k3']]);
    expect(undoableGames(lines, 'me', AT + UNDO_MS)).toEqual([]);
    expect(undoableGames(lines, undefined, AT)).toEqual([]);
  });
});

describe('months', () => {
  it('is the local calendar month, end exclusive', () => {
    const { from, to } = monthRange(AT);
    expect(new Date(from)).toEqual(new Date(2026, 11, 1));
    expect(new Date(to)).toEqual(new Date(2027, 0, 1));
  });

  it('steps across a year', () => {
    expect(new Date(shiftMonth(AT, 1))).toEqual(new Date(2027, 0, 1));
    expect(new Date(shiftMonth(new Date(2026, 0, 31).getTime(), -1))).toEqual(new Date(2025, 11, 1));
  });

  it('finds the earliest month with a game', () => {
    expect(firstMonth([])).toBe(null);
    expect(new Date(firstMonth([{ at: AT }, { at: new Date(2026, 8, 3).getTime() }]))).toEqual(new Date(2026, 8, 1));
  });
});

describe('codes, names and storage', () => {
  it('makes codes from the room alphabet', () => {
    for (let i = 0; i < 50; i++) expect(generateCrewCode()).toMatch(CREW_CODE_RE);
    expect(CREW_CODE_RE.test('ABC0E')).toBe(false);
  });

  it('cleans and defaults crew names within the cap', () => {
    expect(cleanCrewName('  the   gang ')).toBe('the gang');
    expect(cleanCrewName('x'.repeat(50))).toHaveLength(30);
    expect(defaultCrewName('Aki')).toBe('Aki’s crew');
    expect(defaultCrewName('')).toBe('Our crew');
    expect(defaultCrewName('y'.repeat(40)).length).toBeLessThanOrEqual(30);
  });

  it('repairs the stored crew list', () => {
    expect(normalizeCrews(null)).toEqual([]);
    expect(normalizeCrews([{ code: 'ABCDE', name: 'A' }, { code: 'ABCDE' }, { code: 'bad' }, null]))
      .toEqual([{ code: 'ABCDE', name: 'A' }]);
  });

  it('reads a crew with no lines, and drops broken ones, oldest first', () => {
    expect(normalizeCrew(null, 'ABCDE')).toEqual({ name: 'ABCDE', lines: [] });
    const crew = normalizeCrew({
      name: 'Gang',
      lines: { k2: { at: 2, game: 'g', name: 'B', pts: 1, size: 3, won: false }, k1: { at: 1, game: 'g', name: 'A', pts: 0, size: 3 }, x: { at: 3 } },
    });
    expect(crew.name).toBe('Gang');
    expect(crew.lines.map((l) => l.name)).toEqual(['A', 'B']);
    expect(crew.lines.map((l) => l.key)).toEqual(['k1', 'k2']);
    expect(normalizeCrew({ lines: { k: { at: 1, game: 'g', name: 'A', by: 'uid' } } }).lines[0].by).toBe('uid');
  });

  it('makes keys the rules accept', () => {
    expect(lineKey(AT)).toMatch(/^[a-z0-9]{1,12}-[a-z0-9]{12}$/);
    expect(lineKey(AT)).not.toBe(lineKey(AT));
  });
});

describe('the outbox', () => {
  const crews = [{ code: 'ABCDE', name: 'A' }, { code: 'FGHJK', name: 'B' }];
  const lines = crewLinesForGame({ game: 'aniquiz', table, winnerIds: ['a'], forIds: ['a', 'b'], at: AT });

  it('queues every line for every crew, each with its own key', () => {
    const out = queueCrewLines([], crews, lines);
    expect(out).toHaveLength(4);
    expect(new Set(out.map((o) => o.key)).size).toBe(4);
    expect(normalizeOutbox(out)).toEqual(out);
  });

  it('drops the oldest past the cap', () => {
    const full = queueCrewLines([], [crews[0]], Array.from({ length: OUTBOX_MAX }, () => lines[0]));
    const next = queueCrewLines(full, [crews[0]], [lines[1]]);
    expect(next).toHaveLength(OUTBOX_MAX);
    expect(next.at(-1).line.name).toBe('Bo');
  });

  it('drops what the rules would refuse as too late', () => {
    const out = queueCrewLines([], [crews[0]], lines);
    expect(dropStale(out, AT + 1000)).toHaveLength(2);
    expect(dropStale(out, AT + LATE_MAX_MS)).toEqual([]);
  });
});
