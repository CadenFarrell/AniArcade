import { beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNT_KEY } from '../utils/accountSave';
import { createSync } from './accountSync';

const line = (at) => ({ at, game: 'anitune', won: false, place: null, size: 2, with: [], fp: 'x' });
const H = 'aniarcade_history';

let server;
beforeEach(() => { server = { revs: {}, data: {}, writes: 0, down: false }; });
const up = () => { if (server.down) throw new Error('offline'); };
const remote = {
  revs: async () => { up(); return { ...server.revs }; },
  data: async (part) => { up(); return server.data[part]; },
  write: async (part, rev, text) => {
    up();
    if (rev !== (server.revs[part] ?? 0) + 1) return false;
    server.revs[part] = rev; server.data[part] = text; server.writes += 1;
    return true;
  },
};
function device(values = {}, account = {}) {
  const map = new Map(Object.entries({ ...values, [ACCOUNT_KEY]: { uid: 'u', ...account } }).map(([k, v]) => [k, JSON.stringify(v)]));
  const dev = {
    calm: true, full: false, applied: [],
    storage: {
      getItem: (k) => (map.has(k) ? JSON.parse(map.get(k)) : null),
      setItem: (k, v) => { if (dev.full && k === H) return false; map.set(k, JSON.stringify(v)); return true; },
      removeItem: (k) => map.delete(k),
    },
    times: () => (dev.storage.getItem(H)?.kai ?? []).map((e) => e.at),
    play: (...ats) => dev.storage.setItem(H, { kai: ats.map(line) }),
  };
  dev.sync = createSync({ storage: dev.storage, remote, calm: () => dev.calm, onApplied: (p) => dev.applied.push(p) });
  return dev;
}

describe('createSync', () => {
  it('sends only what changed, and nothing when nothing did', async () => {
    const a = device({ [H]: { kai: [line(1)] }, aniguess_profiles: { kai: { name: 'Kai' } } });
    expect(await a.sync.run()).toBe(true);
    expect(server.revs).toEqual({ profiles: 1, history: 1 });
    await a.sync.run({ pull: true });
    expect(server.writes).toBe(2);
    a.play(1, 2);
    expect(a.sync.unsent()).toBe(true);
    await a.sync.run();
    expect(server.revs).toEqual({ profiles: 1, history: 2 });
  });

  it('never sends a new phone’s emptiness, even when the first load fails', async () => {
    await device({ [H]: { kai: [line(1)] } }).sync.run();
    const phone = device({}, { restoring: true });
    server.down = true;
    await expect(phone.sync.run()).rejects.toThrow();
    phone.play(9);
    server.down = false;
    phone.calm = false;
    expect(await phone.sync.run()).toBe(false);
    expect(server.revs.history).toBe(1);
    phone.calm = true;
    expect(await phone.sync.run()).toBe(true);
    expect(phone.times()).toEqual([1]);
    expect(phone.storage.getItem(ACCOUNT_KEY).restoring).toBe(false);
  });

  it('takes the first device’s data when the account never got a save', async () => {
    const a = device({ [H]: { kai: [line(1)] } }, { restoring: true });
    await a.sync.run();
    expect(a.times()).toEqual([1]);
    expect(server.revs.history).toBe(1);
  });

  it('puts two devices’ offline games together on both', async () => {
    const a = device({ [H]: { kai: [line(1)] } });
    await a.sync.run();
    const b = device({}, { restoring: true });
    await b.sync.run();
    a.play(1, 2);
    b.play(1, 3);
    await a.sync.run();
    await b.sync.run();
    await a.sync.run({ pull: true });
    expect(a.times()).toEqual([1, 2, 3]);
    expect(b.times()).toEqual([1, 2, 3]);
    expect(a.sync.unsent() || b.sync.unsent()).toBe(false);
  });

  it('waits for the menu before changing what is here', async () => {
    const a = device({ [H]: { kai: [line(1)] } });
    await a.sync.run();
    const b = device({}, { restoring: true });
    await b.sync.run();
    b.play(1, 2);
    await b.sync.run();
    a.calm = false;
    expect(await a.sync.run({ pull: true })).toBe(false);
    expect(a.times()).toEqual([1]);
    a.calm = true;
    await a.sync.run({ pull: true });
    expect(a.times()).toEqual([1, 2]);
    expect(a.applied).toEqual(['history']);
  });

  it('reads the account back when the browser lost what cannot be rebuilt', async () => {
    const a = device({ [H]: { kai: [line(1)] } });
    await a.sync.run();
    a.storage.removeItem(H);
    await a.sync.run();
    expect(a.times()).toEqual([1]);
  });

  it('leaves the device alone on a save it cannot read or has no room for', async () => {
    const a = device({ [H]: { kai: [line(1)] } });
    await a.sync.run();
    const b = device({}, { restoring: true });
    await b.sync.run();
    a.play(1, 2);
    await a.sync.run();
    b.full = true;
    await expect(b.sync.run({ pull: true })).rejects.toMatchObject({ code: 'storage-full' });
    b.full = false;
    const good = server.data.history;
    server.data.history = 'z:nonsense';
    await expect(b.sync.run({ pull: true })).rejects.toThrow();
    expect(b.times()).toEqual([1]);
    server.data.history = good;
    await b.sync.run({ pull: true });
    expect(b.times()).toEqual([1, 2]);
  });
});
