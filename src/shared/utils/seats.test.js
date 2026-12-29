import { describe, expect, it } from 'vitest';
import { createStateReader, seatFor, tidySeats } from './seats';

const [ann, ben, cy] = ['ann', 'ben', 'cy'].map((id) => ({ id }));
// eslint-disable-next-line no-sparse-arrays
const holed = [ann, , cy];

describe('seatFor', () => {
  it('gives the first player the first slot', () => {
    for (const none of [null, undefined, []]) expect(seatFor(none, 'ann')).toEqual({ slot: 0, seated: false });
  });
  it('adds a newcomer at the end, past any gap', () => {
    expect(seatFor([ann, ben], 'cy')).toEqual({ slot: 2, seated: false });
    expect(seatFor(holed, 'ben')).toEqual({ slot: 3, seated: false });
    expect(seatFor([ann, null, cy], 'ben')).toEqual({ slot: 3, seated: false });
    expect(seatFor({ 0: ann, 7: cy }, 'ben')).toEqual({ slot: 8, seated: false });
  });
  it('finds somebody already seated in their own slot, not their place in line', () => {
    expect(seatFor(holed, 'cy')).toEqual({ slot: 2, seated: true });
    expect(seatFor({ 0: ann, 7: cy }, 'cy')).toEqual({ slot: 7, seated: true });
  });
});

describe('tidySeats', () => {
  it('hands a whole list back untouched', () => {
    const list = [ann, ben];
    expect(tidySeats(list)).toBe(list);
  });
  it('closes gaps in every shape the database returns', () => {
    for (const raw of [holed, [ann, null, cy], { 0: ann, 7: cy }, { 10: cy, 9: ann }]) {
      expect(tidySeats(raw)).toEqual([ann, cy]);
    }
    expect(tidySeats(null)).toEqual([]);
  });
});

// The parts of a DataSnapshot the reader uses, counting how often each path is read.
const snapshot = (value, reads = {}, at = '') => ({
  key: at.split('/').pop(),
  val: () => { reads[at] = (reads[at] ?? 0) + 1; return structuredClone(value ?? null); },
  child: (p) => snapshot(p.split('/').reduce((o, k) => o?.[k], value), reads, at ? `${at}/${p}` : p),
  forEach: (fn) => { for (const k of Object.keys(value ?? {})) fn(snapshot(value[k], reads, at ? `${at}/${k}` : k)); },
});

describe.each([
  ['players', (players, rest) => ({ ...rest, players }), (s) => s.players],
  ['gameSession/players', (players, rest) => ({ ...rest, gameSession: { players, settings: 1 } }), (s) => s.gameSession?.players],
])('createStateReader at %s', (path, make, list) => {
  // Copies every player, as most games' normalizeState does.
  const normalize = (v) => (list(v) ? make(list(v).map((p) => ({ ...p })), v) : v);

  it('keeps the same list while something else changes, and never reads it again', () => {
    const reads = {};
    const reader = createStateReader(path);
    const one = reader.read(snapshot(make([ann, ben], { ready: 1 }), reads), normalize).state;
    const two = reader.read(snapshot(make([ann, ben], { ready: 2 }), reads), normalize).state;
    expect(two.ready).toBe(2);
    expect(list(two)).toBe(list(one));
    expect(list(two)).toEqual([ann, ben]);
    expect(reads[path]).toBe(1);
  });

  it('reads it again once told, and keeps the new one', () => {
    const reader = createStateReader(path);
    reader.read(snapshot(make([ann], {})), normalize);
    reader.seatsChanged();
    expect(reader.isStale()).toBe(true);
    const now = reader.read(snapshot(make([ann, null, cy], {})), normalize).state;
    expect(reader.isStale()).toBe(false);
    expect(list(now)).toEqual([ann, cy]);
    expect(list(reader.read(snapshot(make([ann, null, cy], { ready: 3 })), normalize).state)).toBe(list(now));
  });

  it('lets the list go when the room has none', () => {
    const reader = createStateReader(path);
    reader.read(snapshot(make([ann], {})), normalize);
    reader.seatsChanged();
    expect(list(reader.read(snapshot({ ready: 1 }), normalize).state)).toBeUndefined();
  });
});
