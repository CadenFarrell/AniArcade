import {
  ACCOUNT_KEY, PART_NAMES, VITAL, hashOf, mergePart, normalizeAccount, pack, readPart, unpack, writePart,
} from '../utils/accountSave';

// Keeps this device and its account's save the same (the design is in
// utils/accountSave.js). Knows nothing of Firebase: `remote` is
//
//   revs()                  { [part]: rev }
//   data(part)              the packed text
//   write(part, rev, text)  false when refused, which is another device having written first
//
// `calm()` is whether what is stored may be changed under the app right now: only
// on the plain menu, never during a game or over an open list. Sending is fine
// any time. It is asked again after every wait, just before writing.

const EMPTY = hashOf({});

export function createSync({ storage, remote, calm = () => true, onApplied = () => {} }) {
  const read = () => normalizeAccount(storage.getItem(ACCOUNT_KEY));
  // Read, changed and written with no wait between, so another tab's is kept.
  const keep = (part, base) => {
    const account = read();
    if (account) storage.setItem(ACCOUNT_KEY, { ...account, parts: { ...account.parts, [part]: base } });
  };

  // Resolves false when it has to wait for the menu.
  async function syncPart(part, revs) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const account = read();
      if (!account) return true;
      const base = account.parts[part] ?? { rev: 0, hash: EMPTY };
      const mine = readPart(storage, part);
      const hash = hashOf(mine);
      const rev = revs ? revs[part] ?? 0 : base.rev;
      const lost = VITAL.includes(part) && hash === EMPTY && base.hash !== EMPTY && rev > 0;

      if (account.restoring || lost || (rev > 0 && rev !== base.rev)) {
        if (!calm()) return false;
        const theirs = rev > 0 ? await unpack(await remote.data(part)) : {};
        if (!calm()) return false;
        if (!read()) return true; // signed out while it was on its way
        const now = readPart(storage, part);
        const changed = !account.restoring && !lost && hashOf(now) !== base.hash;
        const next = changed ? mergePart(part, now, theirs) : theirs;
        if (hashOf(next) !== hashOf(now)) {
          if (!writePart(storage, part, next)) {
            // Half of it kept is not a copy of anything: back to what was here.
            writePart(storage, part, now);
            throw Object.assign(new Error('storage full'), { code: 'storage-full' });
          }
          onApplied(part);
        }
        // What the two agree on is THEIRS, so whatever the merge added is still to send.
        keep(part, { rev, hash: hashOf(theirs) });
        if (!changed) return true;
        continue;
      }

      const gone = rev === 0 && base.rev > 0; // the account's copy was deleted: start again at 1
      if (hash === base.hash && !gone) return true;
      const from = rev === 0 ? 0 : base.rev;
      if (await remote.write(part, from + 1, await pack(mine))) {
        keep(part, { rev: from + 1, hash });
        return true;
      }
      revs = await remote.revs();
      if ((revs[part] ?? 0) === from) throw new Error(`refused: ${part}`);
    }
    throw new Error(`never settled: ${part}`);
  }

  /** Whether anything here has not reached the account. */
  function unsent() {
    const account = read();
    return Boolean(account) && (account.restoring
      || PART_NAMES.some((part) => hashOf(readPart(storage, part)) !== (account.parts[part]?.hash ?? EMPTY)));
  }

  /** `pull` also looks for what other devices sent. Resolves true once both sides match. */
  async function run({ pull = false } = {}) {
    let account = read();
    if (!account) return true;
    if (!pull && !account.restoring && !unsent()) return true;
    const revs = pull || account.restoring ? await remote.revs() : null;
    account = read();
    if (!account) return true;
    if (account.restoring && !Object.keys(revs ?? {}).length) {
      // An account that never got its first save: this device's becomes it.
      storage.setItem(ACCOUNT_KEY, { ...account, restoring: false, parts: {} });
    }
    let whole = true;
    for (const part of PART_NAMES) whole = (await syncPart(part, revs)) && whole;
    account = read();
    if (whole && account?.restoring) storage.setItem(ACCOUNT_KEY, { ...account, restoring: false });
    return whole;
  }

  return { run, unsent };
}
