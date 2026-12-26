import { describe, expect, it } from 'vitest';
import { makeCrewInvite, normalizeCrewInvite } from './crewInvite';

describe('the room’s crew invite', () => {
  it('reads back what an inviter writes, with them already in', () => {
    const node = makeCrewInvite({ code: 'ABCDE', name: ' Friday  Crew ' }, { by: 'ana', byName: 'Ana' });
    expect(normalizeCrewInvite(node)).toEqual({
      code: 'ABCDE', name: 'Friday Crew', by: 'ana', byName: 'Ana', joined: ['ana'],
    });
  });

  it('does not count someone who joined the invite before this one', () => {
    const node = { code: 'ABCDE', name: 'New', by: 'ana', joined: { ana: 'ABCDE', ben: 'ZZZZZ' } };
    expect(normalizeCrewInvite(node).joined).toEqual(['ana']);
  });

  it('is nothing without a real code, and repairs the rest', () => {
    for (const raw of [null, 'x', {}, { code: 'abc' }, { joined: { ben: 'ABCDE' } }]) {
      expect(normalizeCrewInvite(raw)).toBe(null);
    }
    expect(normalizeCrewInvite({ code: 'ABCDE' })).toEqual({
      code: 'ABCDE', name: 'ABCDE', by: '', byName: '', joined: [],
    });
  });
});
