// A room's players list as the database holds it, and who sits where in it.
//
// Each player is written to a slot of their own, never as part of the whole
// list: a write to the list sends every player's anime list to every device
// again, which was four fifths of what a lobby downloaded (measured 2026-12-22,
// .claude/rules/online-rooms.md).
//
// The price is that the list can have a gap. AniGuess's Start replaces it with
// whoever was dealt in, and somebody taking slot 4 as it shrinks to three
// leaves slot 3 empty. The database hands a gappy list back as a sparse array,
// or as an object keyed by slot once it is mostly gaps.

/** The list with its gaps closed, in slot order. The same array when there are none. */
export function tidySeats(raw) {
  if (raw == null || typeof raw !== 'object') return [];
  // Index loop, not `every`: array methods skip a sparse array's holes.
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i++) if (!raw[i]) return raw.filter(Boolean);
    return raw;
  }
  return Object.keys(raw).sort((a, b) => a - b).map((k) => raw[k]).filter(Boolean);
}

/**
 * Where a player goes: `{ slot, seated }`. Their own slot when they have one,
 * else the one after the last in use. Gaps are left alone, so that a list only
 * ever grows at the end and nobody's place in the order moves.
 *
 * Takes the RAW list. A slot number read off a tidied one is somebody else's.
 */
export function seatFor(raw, id) {
  let last = -1;
  for (const [key, player] of Object.entries(raw ?? {})) {
    if (!player) continue;
    const slot = Number(key);
    if (player.id === id) return { slot, seated: true };
    last = Math.max(last, slot);
  }
  return { slot: last + 1, seated: false };
}

export function readPath(obj, path) {
  return path.split('/').reduce((o, k) => (o == null ? o : o[k]), obj);
}

// `obj` with the value at `path` replaced, copying only what is on the way there.
function withPath(obj, [key, ...rest], value) {
  return { ...obj, [key]: rest.length ? withPath(obj[key], rest, value) : value };
}

// A snapshot's value with `seats` standing in for the players list, which is
// never read: reading it is most of the cost. A list that is not there stays so.
function valueAround(snap, [key, ...rest], seats) {
  const out = {};
  snap.forEach((child) => {
    if (child.key !== key) out[child.key] = child.val();
    else out[key] = rest.length ? valueAround(child, rest, seats) : seats;
  });
  return out;
}

/**
 * Reads a room's `state` snapshots, handing back the SAME players list until
 * `seatsChanged()` says otherwise.
 *
 * Every change in a room, one Ready tap included, delivers the whole state, and
 * `snap.val()` builds all of it anew: every player's anime list, and with them
 * every useMemo keyed on `players`, on every device. With four 200-show lists
 * that was 130 to 270 ms a tap in a lobby on a slow phone (measured 2026-12-28).
 *
 * The normalized list is kept as well as the raw one, because most games'
 * normalizeState copies each player. So a game's normalizeState must work its
 * players out from the raw players alone, never from the rest of the state.
 */
export function createStateReader(playersPath) {
  const path = playersPath.split('/');
  let raw = null; // null: read the list again
  let normalized = null;
  return {
    seatsChanged() { raw = null; },
    isStale: () => raw === null,
    read(snap, normalize) {
      const again = raw === null;
      if (again) raw = tidySeats(snap.child(playersPath).val());
      const val = valueAround(snap, path, raw);
      const state = normalize(val);
      const list = readPath(state, playersPath);
      if (again || !list || !normalized) {
        normalized = list ?? null;
        return { val, state };
      }
      return { val, state: withPath(state, path, normalized) };
    },
  };
}
