// How many bytes the Realtime Database sends a table of devices, and which part
// of the room they were for. The free plan stops at 10 GB of downloads a month
// (100 connections at once), and nothing had ever counted what a game costs.
//
// Counted at the SDK's own socket. In Node that is faye-websocket, whose one
// receive method every frame passes through, whatever the connection does:
//   - not the SDK's own `bytes_received` stat, which adds up characters, and a
//     Japanese title is three bytes a character;
//   - not a counting proxy in front of the emulator, because the server's
//     handshake names its own host and a device that reconnects goes there.
//
// Two things it cannot see. Encryption, which Firebase bills as well: ~3.5 KB a
// connection and tens of bytes a message (its billing page, read 2026-12-22), so
// it only matters to a game of many tiny messages. And anything the live server
// sends differently from the emulator.
//
// One counter per process. That is one table at a time in both users: the online
// layer plays its seeds in sequence, and vitest gives each smoke file a process.
import { createRequire } from 'node:module';

const bytesOf = (v) => Buffer.byteLength(typeof v === 'string' ? v : JSON.stringify(v) ?? '');

// A server frame's own header: 2 bytes, then 0, 2 or 8 more for the length.
const headerBytes = (n) => (n < 126 ? 2 : n < 65_536 ? 4 : 10);

const PRESENCE = 'presence';
const isTree = (v) => v !== null && typeof v === 'object';

// Which part of the room a path belongs to; null when it holds several parts and
// has to be split by its children. `segs` starts at `rooms`.
function bucketOf(segs) {
  if (segs[0] !== 'rooms') return 'outside the room';
  if (segs.length <= 2) return null;
  const [, , node, child, grandchild] = segs;
  if (node === 'secrets' || node === 'assignments') return 'hidden cards';
  if (node === 'sketch') return 'drawing';
  if (node !== 'state') return 'room door';
  if (child === undefined) return null;
  if (child === 'players') return 'player lists';
  if (child === PRESENCE) return PRESENCE;
  if (child === 'game') return 'game';
  // AniGuess keeps its roster inside its session (useRoomCore's playersPath).
  if (child === 'gameSession') {
    if (grandchild === undefined) return null;
    return grandchild === 'players' ? 'player lists' : 'game';
  }
  return 'other state';
}

// A path that holds several parts (a whole room, on joining) is shared out by how
// long each child is as JSON, so the parts still add up to what arrived.
function share(segs, data, bytes, add) {
  const bucket = bucketOf(segs);
  if (bucket) { add(bucket, bytes); return; }
  const kids = isTree(data) ? Object.entries(data) : [];
  if (!kids.length) { add('other state', bytes); return; }
  const sizes = kids.map(([k, v]) => bytesOf(k) + bytesOf(v));
  const total = sizes.reduce((a, b) => a + b, 0);
  kids.forEach(([k, v], i) => share([...segs, ...k.split('/').filter(Boolean)], v, (bytes * sizes[i]) / total, add));
}

/** Files one whole server message: add(bucket, bytes) once or more. */
export function fileMessage(text, bytes, add) {
  let msg = null;
  try { msg = JSON.parse(text); } catch { /* a keepalive, or not ours to read */ }
  const body = msg?.t === 'd' ? msg.d?.b : null;
  // Pushes ({ a: 'd' | 'm', b: { p, d } }) name their path. Acks, handshakes and
  // one-off reads do not.
  if (typeof body?.p !== 'string') { add('protocol', bytes); return; }
  share(body.p.split('/').filter(Boolean), body.d, bytes, add);
}

/** The counting alone, with no socket: feed it (socket, frame) as they arrive. */
export function createCounter() {
  let phase;
  let phases;
  let open; // socket → { left, parts, bytes } for a message split over frames

  const add = (bucket, bytes) => {
    const into = (phases[phase] ??= {});
    into[bucket] = (into[bucket] ?? 0) + bytes;
  };

  const counter = {
    reset(first = 'lobby') { phase = first; phases = {}; open = new WeakMap(); },
    mark(next) { phase = next; },
    frame(socket, data) {
      const n = bytesOf(data);
      const bytes = n + headerBytes(n);
      const text = String(data);
      const held = open.get(socket);
      if (held) {
        held.parts.push(text);
        held.bytes += bytes;
        if (held.parts.length < held.count) return;
        open.delete(socket);
        fileMessage(held.parts.join(''), held.bytes, add);
        return;
      }
      // A long message is announced by a bare frame count (the SDK's
      // extractFrameCount_, with its same six-character limit).
      if (text.length <= 6 && Number(text) > 0) {
        open.set(socket, { count: Number(text), parts: [], bytes });
        return;
      }
      fileMessage(text, bytes, add);
    },
    total: () => Object.values(phases).flatMap((p) => Object.values(p)).reduce((a, b) => a + b, 0),
    // Whole bytes per phase, and per part of the room within each.
    read() {
      const out = {};
      for (const [name, parts] of Object.entries(phases)) {
        const byPath = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, Math.round(v)]));
        out[name] = { bytes: Math.round(Object.values(parts).reduce((a, b) => a + b, 0)), byPath };
      }
      // Nothing at all means the SDK stopped using this socket, never a free game.
      if (!counter.total()) throw new Error('dataUse counted no bytes: is the SDK still on faye-websocket?');
      return out;
    },
  };
  counter.reset();
  return counter;
}

let installed = null;

/** The process's counter, hooked into the SDK's socket on the first call. */
export function countDataUse() {
  if (installed) return installed;
  // Resolved from the SDK, not from here, so it is the very copy the SDK loads.
  const fromHere = createRequire(`${import.meta.dirname}/dataUse.js`);
  const fromFirebase = createRequire(fromHere.resolve('firebase/database'));
  const fromSdk = createRequire(fromFirebase.resolve('@firebase/database'));
  const proto = fromSdk('faye-websocket').Client.prototype;
  const receive = proto._receiveMessage;
  if (typeof receive !== 'function') throw new Error('dataUse: faye-websocket has no _receiveMessage to count at');
  const counter = createCounter();
  proto._receiveMessage = function counted(data) {
    counter.frame(this, data);
    return receive.call(this, data);
  };
  installed = counter;
  return counter;
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/**
 * One line per game from the online runs' records, dearest game first: median
 * bytes per device for the lobby and for everything after Start, and the part of
 * the room most of the game's bytes went on. Only runs that finished count.
 */
export function dataUseRows(files) {
  return files.flatMap(({ game, runs }) => {
    const done = runs.filter((r) => r.outcome === 'pass' && r.data?.game && r.data.seats);
    if (!done.length) return [];
    const each = (phase) => median(done.map((r) => (r.data[phase]?.bytes ?? 0) / r.data.seats));
    const parts = {};
    for (const r of done) for (const [k, v] of Object.entries(r.data.game.byPath)) parts[k] = (parts[k] ?? 0) + v;
    const all = Object.values(parts).reduce((a, b) => a + b, 0);
    const [top, topBytes] = Object.entries(parts).sort((a, b) => b[1] - a[1])[0];
    return [{
      game, runs: done.length, lobby: each('lobby'), inGame: each('game'),
      most: Math.max(...done.map((r) => r.data.game.bytes / r.data.seats)),
      top, topShare: topBytes / all,
    }];
  }).sort((a, b) => b.inGame - a.inGame);
}

const kb = (n) => (n / 1000).toFixed(1);

/** The same as markdown table lines; [] when no run measured anything. */
export function dataUseTable(files) {
  const rows = dataUseRows(files);
  if (!rows.length) return [];
  return [
    '| game | runs | lobby KB | game KB | most KB | mostly |', '| --- | --- | --- | --- | --- | --- |',
    ...rows.map((r) => `| ${r.game} | ${r.runs} | ${kb(r.lobby)} | ${kb(r.inGame)} | ${kb(r.most)} | ${r.top} ${Math.round(r.topShare * 100)}% |`),
  ];
}
