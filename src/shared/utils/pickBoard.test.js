import { describe, expect, it } from 'vitest';
import { agreedPick, isLocked, lockPick, newPick, readBoard, roundStamp } from './pickBoard';

const stamp = roundStamp('m1', 1);
const opts = { stamp, seatIds: ['ann', 'ben', 'cat'], voterIds: ['ben', 'cat'] };
const levi = { id: 'p1', stamp, value: { name: 'Levi' } };
const luffy = { id: 'p2', stamp, value: { name: 'Luffy' } };

describe('the pick board', () => {
  it('keeps two picks made at the same moment, in seat order', () => {
    const board = readBoard({ picks: { cat: luffy, ben: levi } }, opts);
    expect(board.map((p) => [p.by, p.value.name])).toEqual([['ben', 'Levi'], ['cat', 'Luffy']]);
  });

  it('agrees only when everyone approves the same pick', () => {
    const picks = { ben: levi, cat: luffy };
    expect(agreedPick(readBoard({ picks, votes: { ben: 'p1', cat: 'p2' } }, opts), opts.voterIds)).toBeNull();
    expect(agreedPick(readBoard({ picks, votes: { ben: 'p2', cat: 'p2' } }, opts), opts.voterIds).id).toBe('p2');
    expect(agreedPick([], [])).toBeNull();
  });

  it('drops the votes for a pick its owner changed, and no others', () => {
    const votes = { ben: 'p2', cat: 'p1' };
    const [mine, theirs] = readBoard({ picks: { ben: newPick({ name: 'Eren' }, stamp), cat: luffy }, votes }, opts);
    expect(mine.approvedBy).toEqual([]);
    expect(theirs.approvedBy).toEqual(['ben']);
  });

  it('ignores a leaver’s vote and keeps their pick', () => {
    const board = readBoard({ picks: { cat: luffy }, votes: { ben: 'p2' } }, { ...opts, voterIds: ['ben'] });
    expect(agreedPick(board, ['ben']).by).toBe('cat');
  });

  it('never brings back a pick from another round or the last match', () => {
    const node = { picks: { ben: levi }, votes: { ben: 'p1', cat: 'p1' } };
    expect(readBoard(node, { ...opts, stamp: roundStamp('m1', 2) })).toEqual([]);
    expect(readBoard(node, { ...opts, stamp: roundStamp('m2', 1) })).toEqual([]);
    expect(readBoard(null, opts)).toEqual([]);
  });

  it('locks the agreed pick once, and nothing that is no longer agreed', () => {
    const node = { picks: { ben: levi }, votes: { ben: 'p1', cat: 'p1' }, character: { name: 'Old' }, forRound: 'm1:0' };
    const locked = lockPick(node, { ...opts, field: 'character' });
    expect(locked.character.name).toBe('Levi');
    expect(isLocked(locked, stamp)).toBe(true);
    expect(lockPick(locked, { ...opts, field: 'character' })).toBeUndefined();
    expect(lockPick({ ...node, votes: { ben: 'p1' } }, { ...opts, field: 'character' })).toBeUndefined();
    // A first run with nothing cached must still reach the server.
    expect(lockPick(null, { ...opts, field: 'character' })).toBeNull();
  });
});
