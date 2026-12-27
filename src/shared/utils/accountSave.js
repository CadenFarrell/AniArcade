import { normalizeAchievements } from './achievements';
import { FRIENDS_KEY, normalizeSaved } from './friends';
import { PREFS_KEY } from './gamePrefs';
import { GROUPS_KEY, normalizeSavedGroups } from './groups';
import { HISTORY_KEY, MAX_PER_PROFILE, normalizeHistory } from './history';

// What a Google account keeps, and how two copies of it are put together (settled
// with Caden 2026-12-27). Pure: accountSync.js moves it, account.js signs in.
//
//   saves/{uid}/revs/{part} = 3          one small read says what has moved
//   saves/{uid}/data/{part} = 'z:…'      this device's keys for that part, packed
//
// - PARTS, so one finished game sends history and not the anime lists too.
// - The rules take a write only at exactly `rev + 1`, so a device that missed one
//   is refused, reads it, merges and tries again. Nothing is written over unseen.
// - Whether this device has something to send is worked out by comparing it with
//   the last copy both sides agreed on (`hash`), never by a flag: a flag set a moment before
//   the tab closed would be a game that never reached the account.

export const ACCOUNT_KEY = 'aniarcade_account';

// The profile keys are spelled out for resetKeys.js's reason.
export const PARTS = {
  profiles: ['aniguess_profiles', 'aniarcade_active_profile'],
  history: [HISTORY_KEY],
  achievements: ['aniarcade_achievements'],
  settings: [PREFS_KEY],
  // The friend code and the flag that starts the friends watch: without them a
  // new device has the friends (they hang off the uid) and never shows them.
  friends: [FRIENDS_KEY, GROUPS_KEY],
  // What players made themselves, which nothing can rebuild.
  made: [
    'anirank_tier_lists', 'anirank_custom_prompts', 'anidraft_custom_roles', 'aniout_custom_boards',
    'anitag_custom_categories', 'aniwave_custom_spectra',
  ],
};
export const PART_NAMES = Object.keys(PARTS);
const PART_OF = Object.fromEntries(Object.entries(PARTS).flatMap(([part, keys]) => keys.map((k) => [k, part])));
/** Which part a storage key belongs to, or undefined. */
export const partOf = (key) => PART_OF[key];

// A device never empties these on purpose (deleting every profile leaves `{}`),
// so finding them GONE is lost storage, and is answered by reading the account
// rather than by sending it the loss.
export const VITAL = ['profiles', 'history', 'achievements'];

const isMap = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);

export function readPart(storage, part) {
  const out = {};
  for (const key of PARTS[part]) {
    const value = storage.getItem(key);
    if (value != null) out[key] = value;
  }
  return out;
}

/** Returns false when the browser would not keep it (storage full). */
export function writePart(storage, part, values) {
  let kept = true;
  for (const key of PARTS[part]) {
    if (values[key] == null) storage.removeItem(key);
    else if (storage.setItem(key, values[key]) === false) kept = false;
  }
  return kept;
}

// cyrb53: 53 bits is plenty to tell one device's own copies apart, and unlike
// crypto.subtle it is synchronous, so a copy can be read, compared and replaced
// with nothing else writing in between.
export function hashOf(values) {
  const text = JSON.stringify(values);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

// --- Packing -------------------------------------------------------------------

// A 200-show list is about 0.9 MB as JSON and the free database holds 1 GB, so
// it goes gzipped: 'z:' + base64, or 'j:' + plain JSON where the browser has no
// CompressionStream. Each reads the other's, bar a browser that cannot unzip.
const through = async (bytes, stream) => new Uint8Array(await new Response(
  new Response(bytes).body.pipeThrough(stream),
).arrayBuffer());

export async function pack(values) {
  const json = JSON.stringify(values);
  if (typeof CompressionStream === 'undefined') return `j:${json}`;
  const bytes = await through(new TextEncoder().encode(json), new CompressionStream('gzip'));
  let binary = '';
  // In slices: spreading a whole save into one call overflows the stack.
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `z:${btoa(binary)}`;
}

/** Throws on anything it cannot read, so a damaged save never replaces a good device. */
export async function unpack(text) {
  let json = null;
  if (typeof text === 'string' && text.startsWith('j:')) json = text.slice(2);
  if (typeof text === 'string' && text.startsWith('z:')) {
    const bytes = Uint8Array.from(atob(text.slice(2)), (c) => c.charCodeAt(0));
    json = new TextDecoder().decode(await through(bytes, new DecompressionStream('gzip')));
  }
  const values = json == null ? null : JSON.parse(json);
  if (!isMap(values)) throw new Error('unreadable save');
  return values;
}

// --- Two devices that both changed -----------------------------------------------

// Only when both played since they last agreed, one of them offline. `mine` is
// this device's, `theirs` the account's.

const byKey = (a, b, join) => Object.fromEntries(
  [...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, k in a && k in b ? join(a[k], b[k]) : a[k] ?? b[k]]),
);
const higher = (a, b) => byKey(a, b, Math.max);

const mergeProfiles = (mine, theirs) => byKey(mine, theirs, (a, b) => ((b.lastUsedAt ?? 0) > (a.lastUsedAt ?? 0) ? b : a));

function mergeHistory(mine, theirs) {
  return byKey(normalizeHistory(mine), normalizeHistory(theirs), (a, b) => {
    const seen = new Map([...b, ...a].map((e) => [`${e.at}|${e.game}|${e.fp}`, e]));
    return [...seen.values()].sort((x, y) => x.at - y.at).slice(-MAX_PER_PROFILE);
  });
}

// The higher of each count, never the sum: both devices' counts already hold
// everything from before they parted, and adding would count that twice.
function mergeAchievements(mine, theirs) {
  return byKey(normalizeAchievements(mine), normalizeAchievements(theirs), (a, b) => {
    const last = b.awardsAt > a.awardsAt ? b : a;
    return {
      name: a.name || b.name,
      stats: {
        played: Math.max(a.stats.played, b.stats.played),
        won: Math.max(a.stats.won, b.stats.won),
        run: Math.max(a.stats.run, b.stats.run),
        bestStreak: Math.max(a.stats.bestStreak, b.stats.bestStreak),
        perGame: byKey(a.stats.perGame, b.stats.perGame, higher),
        met: [...new Set([...a.stats.met, ...b.stats.met])],
        bigTableWin: a.stats.bigTableWin || b.stats.bigTableWin,
      },
      awards: higher(a.awards, b.awards),
      roasts: Math.max(a.roasts, b.roasts),
      unlocked: byKey(a.unlocked, b.unlocked, Math.min),
      awardsFp: last.awardsFp,
      awardsAt: last.awardsAt,
    };
  });
}

// Things players made: everything from both, and this device's where one thing
// was edited on each. A thing with an `id` is one thing, so it is never mixed.
function mergeMade(mine, theirs) {
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const idOf = (x) => x?.id ?? JSON.stringify(x);
    const have = new Set(mine.map(idOf));
    return [...mine, ...theirs.filter((x) => !have.has(idOf(x)))];
  }
  if (isMap(mine) && isMap(theirs) && !('id' in mine)) return byKey(mine, theirs, mergeMade);
  return mine;
}

function mergeFriends(mine, theirs) {
  const [a, b] = [normalizeSaved(mine[FRIENDS_KEY]), normalizeSaved(theirs[FRIENDS_KEY])];
  const [g, h] = [normalizeSavedGroups(mine[GROUPS_KEY]), normalizeSavedGroups(theirs[GROUPS_KEY])];
  return {
    [FRIENDS_KEY]: { ...(b.code ? b : a), on: a.on || b.on },
    [GROUPS_KEY]: { synced: { ...h.synced, ...g.synced }, declined: [...new Set([...h.declined, ...g.declined])].slice(-50) },
  };
}

const JOIN = {
  aniguess_profiles: mergeProfiles,
  [HISTORY_KEY]: mergeHistory,
  aniarcade_achievements: mergeAchievements,
  // An option is replaced whole: several are arrays, and half of each is neither.
  [PREFS_KEY]: (mine, theirs) => byKey(mine, theirs, (a, b) => ({ ...b, ...a })),
};

export function mergePart(part, mine, theirs) {
  if (part === 'friends') return mergeFriends(mine, theirs);
  // With nothing to say which is newer, this device keeps its own.
  return Object.fromEntries(PARTS[part].flatMap((key) => {
    const [a, b] = [mine[key], theirs[key]];
    if (a == null && b == null) return [];
    if (a == null || b == null) return [[key, a ?? b]];
    if (JOIN[key] && isMap(a) && isMap(b)) return [[key, JOIN[key](a, b)]];
    return [[key, part === 'made' ? mergeMade(a, b) : a]];
  }));
}

// --- What this device remembers --------------------------------------------------

/**
 * `{ uid, email, restoring, parts: { [part]: { rev, hash } } }`, or null when
 * nobody is signed in. `restoring` is "the account's save has not all arrived":
 * until it has, nothing is sent, or a new phone would save its emptiness.
 */
export function normalizeAccount(raw) {
  if (!isMap(raw) || typeof raw.uid !== 'string' || !raw.uid) return null;
  const parts = {};
  for (const part of PART_NAMES) {
    const p = raw.parts?.[part];
    if (Number.isInteger(p?.rev) && p.rev >= 0 && typeof p.hash === 'string') parts[part] = { rev: p.rev, hash: p.hash };
  }
  return { uid: raw.uid, email: typeof raw.email === 'string' ? raw.email : '', restoring: raw.restoring === true, parts };
}

/** Whether signing in to an account with its own save would replace anything here. */
export function hasOwnData(storage) {
  return isMap(storage.getItem('aniguess_profiles')) && Object.keys(storage.getItem('aniguess_profiles')).length > 0
    || Object.keys(normalizeHistory(storage.getItem(HISTORY_KEY))).length > 0
    || normalizeSaved(storage.getItem(FRIENDS_KEY)).on
    || PARTS.made.some((key) => Object.keys(storage.getItem(key) ?? {}).length > 0);
}

/** An app's built-in browser, where Google refuses to sign anybody in. */
export const inAppBrowser = (ua = '') => /FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|TikTok|musical_ly|Discord|Reddit|; wv\)/i.test(ua);
