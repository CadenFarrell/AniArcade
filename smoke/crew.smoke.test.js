import { describe, it, expect, vi } from 'vitest';
import { ref, get, set, remove } from 'firebase/database';
import {
  FIREBASE_MODULE, REPO, STORAGE_MODULE, device, firebaseDevice, memStorage, profile, seatTable, until,
} from './harness';

// The crew board (src/shared/services/crew.js) against the real rules in
// database.rules.json: a code is claimed once, only a crew's members read it
// or post to it, a line is never overwritten, only the device that posted it
// deletes it and only for an hour, and every field is capped.

const NS = 'demo-aniguess-default-rtdb';
async function adminGet(path) {
  const res = await fetch(`http://127.0.0.1:9000/${path}.json?ns=${NS}`, { headers: { Authorization: 'Bearer owner' } });
  return res.json();
}

// The real service, over one simulated device's Firebase and storage.
async function crewDevice(label) {
  const fb = firebaseDevice(label);
  const storage = memStorage();
  vi.resetModules();
  vi.doMock(FIREBASE_MODULE, () => ({
    firebaseEnabled: true,
    getFirebaseAuth: () => fb.auth,
    getFirebaseDb: () => fb.db,
    ensureSignedIn: fb.ensureSignedIn,
  }));
  vi.doMock(STORAGE_MODULE, () => ({ storage }));
  const mod = await import(/* @vite-ignore */ `${REPO}/src/shared/services/crew.js`);
  // Connect NOW, while this device's mock is the one registered. crew.js
  // imports Firebase on first use and keeps the connection; first used after
  // the next device's doMock, it would import THAT device's Firebase and act
  // as the wrong uid (which is how an outsider first "read" a crew here). A
  // read of a crew nobody made connects, and is refused.
  await mod.readCrew('AAAAA').catch(() => {});
  const uid = await fb.ensureSignedIn();
  return { ...fb, uid, storage, crew: mod };
}

const line = (over = {}) => ({ at: Date.now(), game: 'aniquiz', name: 'Ayu', pts: 1, size: 3, won: false, ...over });
// Fixed per run, so two writes to key(2) are writes to ONE line.
const STAMP = Date.now().toString(36);
const key = (n) => `${STAMP}-aaaaaaaaaa${String(n).padStart(2, '0')}`;
const table = [{ id: 'p1', name: 'Caden' }, { id: 'p2', name: 'Ayu' }, { id: 'p3', name: 'Mo' }];

describe('crews', () => {
  it('creates, joins, and posts one line per person from the device that recorded them', async () => {
    const [host, friend] = [await crewDevice('host'), await crewDevice('friend')];
    const made = await host.crew.createCrew('Night owls');
    expect(made.name).toBe('Night owls');
    const joined = await friend.crew.joinCrew(made.code.toLowerCase());
    expect(joined).toEqual({ code: made.code, name: 'Night owls' });

    // One online game, three seats: each device posts only its own player.
    const game = { game: 'aniquiz', table, winnerIds: ['p1'], places: { p1: 1, p2: 2, p3: 3 } };
    host.crew.postCrewGame({ ...game, forIds: ['p1'] });
    friend.crew.postCrewGame({ ...game, forIds: ['p2'] });
    await Promise.all([host.crew.flushCrewOutbox(), friend.crew.flushCrewOutbox()]);

    const board = await friend.crew.readCrew(made.code);
    expect(board.lines.map((l) => [l.name, l.pts, l.won]).sort()).toEqual([['Ayu', 1, false], ['Caden', 2, true]]);
    expect(host.storage.getItem('aniarcade_crew_outbox')).toBe(null);
  });

  it('refuses a join to no crew, and a claim on a taken code', async () => {
    const [a, b] = [await crewDevice('owner'), await crewDevice('squatter')];
    await expect(b.crew.joinCrew('ZZZZZ')).rejects.toThrow(/no crew ZZZZZ/);
    const made = await a.crew.createCrew('Ours');
    await expect(set(ref(b.db, `crews/${made.code}/createdAt`), 1)).rejects.toThrow(/permission/i);
    await expect(set(ref(b.db, 'crews/BAD0O/createdAt'), 1)).rejects.toThrow(/permission/i);
  });

  it('lets only members read or post, and nobody overwrite a line or delete an unsigned one', async () => {
    const [member, outsider] = [await crewDevice('member'), await crewDevice('outsider')];
    const { code } = await member.crew.createCrew('Closed');
    await expect(get(ref(outsider.db, `crews/${code}`))).rejects.toThrow(/permission/i);
    await expect(get(ref(outsider.db, 'crews'))).rejects.toThrow(/permission/i);
    await expect(set(ref(outsider.db, `crews/${code}/lines/${key(1)}`), line())).rejects.toThrow(/permission/i);
    await expect(set(ref(outsider.db, `crews/${code}/name`), 'Mine now')).rejects.toThrow(/permission/i);
    await expect(set(ref(outsider.db, `crews/${code}/members/${member.uid}`), true)).rejects.toThrow(/permission/i);

    await set(ref(member.db, `crews/${code}/lines/${key(2)}`), line());
    await expect(set(ref(member.db, `crews/${code}/lines/${key(2)}`), line({ pts: 2 }))).rejects.toThrow(/permission/i);
    await expect(remove(ref(member.db, `crews/${code}/lines/${key(2)}`))).rejects.toThrow(/permission/i);
    await expect(remove(ref(member.db, `crews/${code}`))).rejects.toThrow(/permission/i);
  });

  it('lets the device that posted a game undo it for an hour, and nobody else', async () => {
    const [mine, other] = [await crewDevice('poster'), await crewDevice('bystander')];
    const { code } = await mine.crew.createCrew('Undoers');
    await other.crew.joinCrew(code);
    const at = (dev, n) => ref(dev.db, `crews/${code}/lines/${key(n)}`);

    // Through the real service: posted, then taken back, and a flush after it posts nothing.
    mine.crew.postCrewGame({ game: 'aniquiz', table, winnerIds: ['p1'], places: {}, forIds: ['p1', 'p2', 'p3'] });
    await mine.crew.flushCrewOutbox();
    expect(Object.values(await adminGet(`crews/${code}/lines`)).map((l) => l.by)).toEqual([mine.uid, mine.uid, mine.uid]);
    await mine.crew.undoCrewLines(mine.crew.lastCrewPost().refs);
    await mine.crew.flushCrewOutbox();
    expect(await adminGet(`crews/${code}/lines`)).toBe(null);

    // Another member's line, and one signed as somebody else.
    await set(at(mine, 30), line({ by: mine.uid }));
    await expect(remove(at(other, 30))).rejects.toThrow(/permission/i);
    await expect(set(at(mine, 30), line({ by: mine.uid, pts: 2 }))).rejects.toThrow(/permission/i);
    await expect(set(at(other, 31), line({ by: mine.uid }))).rejects.toThrow(/permission/i);
    await remove(at(mine, 30));

    // Past the hour: refused, and the service says so.
    await set(at(mine, 32), line({ by: mine.uid, at: Date.now() - 61 * 60_000 }));
    await expect(mine.crew.undoCrewLines([{ code, key: key(32) }])).rejects.toThrow(/too late/);
  });

  it('refuses a line out of shape', async () => {
    const dev = await crewDevice('shapes');
    const { code } = await dev.crew.createCrew('Strict');
    const at = (n) => ref(dev.db, `crews/${code}/lines/${key(n)}`);
    const bad = [
      line({ extra: 1 }),
      line({ name: 'x'.repeat(41) }),
      line({ name: '' }),
      line({ pts: 3 }),
      line({ size: 21, pts: 1 }),
      line({ size: 1, pts: 0 }),
      line({ won: 'yes' }),
      line({ at: Date.now() + 10 * 60_000 }),
      line({ at: Date.now() - 31 * 24 * 60 * 60_000 }),
    ];
    for (const [i, value] of bad.entries()) {
      await expect(set(at(10 + i), value), JSON.stringify(value)).rejects.toThrow(/permission/i);
    }
    await expect(set(ref(dev.db, `crews/${code}/lines/not-a-key`), line())).rejects.toThrow(/permission/i);
    await expect(set(ref(dev.db, `crews/${code}/name`), 'y'.repeat(31))).rejects.toThrow(/permission/i);
    await expect(set(ref(dev.db, `crews/${code}/members/${dev.uid}`), 'yes')).rejects.toThrow(/permission/i);
    await expect(set(ref(dev.db, `crews/${code}/stuff`), 1)).rejects.toThrow(/permission/i);
    // A late line inside the window is taken: that is what the outbox sends.
    await set(at(99), line({ at: Date.now() - 2 * 24 * 60 * 60_000 }));
  });

  it('leaves: the board closes to that device and its lines stay', async () => {
    const [stay, go] = [await crewDevice('stays'), await crewDevice('goes')];
    const { code } = await stay.crew.createCrew('Leavers');
    await go.crew.joinCrew(code);
    go.crew.postCrewGame({ game: 'aniquiz', table, winnerIds: ['p2'], places: {}, forIds: ['p2'] });
    await go.crew.flushCrewOutbox();
    await go.crew.leaveCrew(code);
    expect(go.crew.readCrews()).toEqual([]);
    await expect(get(ref(go.db, `crews/${code}`))).rejects.toThrow(/permission/i);
    const stored = await adminGet(`crews/${code}/lines`);
    expect(Object.values(stored).map((l) => l.name)).toEqual(['Ayu']);
  });
});

// The room's invite (src/shared/utils/crewInvite.js): offered through the room,
// joined by each device's own press, and both end up reading one crew.
describe('inviting a room to a crew', () => {
  it('reaches the table, counts who joined, and starts again when replaced', async () => {
    // The crew services first: each must connect under its own mock (above).
    const [host, friend] = [await crewDevice('inv-host'), await crewDevice('inv-friend')];
    const HOOK = ['src/games/anipeek/hooks/usePeekRoom.js', 'usePeekRoom'];
    const [A, B] = [device('inv-a', ...HOOK), device('inv-b', ...HOOK)];
    try {
      await seatTable([A, B], [profile('Ada'), profile('Bo')]);
      const made = await host.crew.createCrew('Room crew');
      await A.act((r) => r.handoff.crew.inviteCrew(made));
      await until(() => B.r.handoff.crew.invite?.code === made.code, { what: 'the invite reaches the table' });
      expect(B.r.handoff.crew.invite).toEqual({ ...made, by: 'ada', byName: 'Ada', joined: ['ada'] });

      await friend.crew.joinCrew(B.r.handoff.crew.invite.code);
      await B.act((r) => r.handoff.crew.markCrewJoined(made.code));
      await until(() => A.r.handoff.crew.invite.joined.length === 2, { what: 'the host sees them in' });
      expect((await friend.crew.readCrew(made.code)).name).toBe('Room crew');

      const other = await host.crew.createCrew('Second crew');
      await A.act((r) => r.handoff.crew.inviteCrew(other));
      // A late "I'm in" for the first crew is not a yes to this one.
      await B.act((r) => r.handoff.crew.markCrewJoined(made.code));
      await until(() => B.r.handoff.crew.invite?.code === other.code, { what: 'the new invite' });
      expect(B.r.handoff.crew.invite.joined).toEqual(['ada']);
    } finally {
      [A, B].forEach((d) => d.unmount());
    }
  });
});
