// The deciding half of `npm run refresh` (scripts/refresh-data.js): which cached shows have to be
// asked for again, how fresh numbers are laid over an old answer, and when a new pack has lost
// too much to ship. Pure and Node-safe; the network and the files are in factSources/.

const DAY = 86_400_000;
// Credits, cast and episode titles are still being filled in for a while after a last episode.
const SETTLE_DAYS = 60;
const DONE = new Set(['FINISHED', 'CANCELLED']);

/**
 * Whether a show has to be fetched whole again: it had not finished, and settled, when its cached
 * answer was taken. `fresh` is its row from the stats query, `fetchedAt` the cached answer's time (ms).
 */
export function needsRefetch(fresh, fetchedAt) {
  if (!fresh) return false;
  if (!DONE.has(fresh.status)) return true;
  const { year, month, day } = fresh.endDate ?? {};
  if (!year) return false;
  // A date with no month or day could be any time that year, so it counts as the end of it.
  return Date.UTC(year, (month ?? 12) - 1, day ?? 28) + SETTLE_DAYS * DAY > fetchedAt;
}

/**
 * A cached Media with today's numbers. Only numbers move: a value the fresh answer lacks keeps the
 * old one, and nothing is added or removed.
 */
export function overlayStats(media, fresh) {
  if (!media || !fresh) return media;
  const faves = new Map((fresh.characters?.edges ?? []).map((e) => [e.node?.id, e.node?.favourites]));
  return {
    ...media,
    popularity: fresh.popularity ?? media.popularity,
    averageScore: fresh.averageScore ?? media.averageScore,
    favourites: fresh.favourites ?? media.favourites,
    ...(media.characters ? {
      characters: {
        ...media.characters,
        edges: (media.characters.edges ?? []).map((e) => {
          const n = faves.get(e.node?.id);
          return n == null ? e : { ...e, node: { ...e.node, favourites: n } };
        }),
      },
    } : {}),
  };
}

/** `pack-v8.json` → 9. A pack's NAME has to move with its content: browsers keep one for a year. */
export function nextPackVersion(current) {
  const n = Number(/^pack-v(\d+)\.json$/.exec(current ?? '')?.[1]);
  return Number.isInteger(n) ? n + 1 : 1;
}

/** How many subjects a pack has, and how many of them carry each field: { shows, 'shows.studio', … }. */
export function coverageOf(pack) {
  const out = {};
  for (const section of ['shows', 'characters']) {
    const entries = Object.values(pack?.[section] ?? {});
    out[section] = entries.length;
    for (const entry of entries) {
      for (const field of Object.keys(entry)) out[`${section}.${field}`] = (out[`${section}.${field}`] ?? 0) + 1;
    }
  }
  return out;
}

export const MAX_FALL = 0.05;

/** Every count that fell by more than MAX_FALL: [{ what, before, after }]. Empty is good to ship. */
export function coverageFalls(before, after) {
  return Object.entries(before)
    .filter(([what, n]) => n > 0 && (after[what] ?? 0) < n * (1 - MAX_FALL))
    .map(([what, n]) => ({ what, before: n, after: after[what] ?? 0 }));
}
