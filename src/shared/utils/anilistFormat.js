// Pure, framework- and Node-free formatting/filtering logic for AniList character
// data. Shared by generateProfiles.js (Node dev script) and src/shared/services/anilist.js
// (browser import flow) so both paths produce identical character shapes.
//
// Explicit .js extensions on imports, for facts.js's reason: generateFacts.js
// imports this module under plain Node, which has no extensionless resolution.
import { SEASON_RELATIONS } from './franchise.js';
import { isGenericName } from './character.js';

// The ids of other ANIME this media is a season of / continues into. Ids that
// aren't in the user's own list are kept deliberately: they bridge seasons the
// user skipped (Attack on Titan S3 and S4 only connect through "S3 Part 2").
export function seasonRelatedIds(media) {
  const ids = [];
  for (const edge of media?.relations?.edges ?? []) {
    if (edge?.node?.type === 'ANIME' && SEASON_RELATIONS.has(edge.relationType)) {
      ids.push(edge.node.id);
    }
  }
  return ids;
}

/**
 * One AniList Media, as a list entry: the shape groupIntoFranchises,
 * summarizeGroupStats and the import checklist all read.
 *
 * ONE function for every path a show can arrive by, and that is what makes a
 * player's tracking site invisible to every game. An AniList list, a Kitsu
 * library, a MyAnimeList list and a MAL export file all end up as AniList ids
 * hydrated through this — so the same show carries the same title, the same
 * stats on the same scale and the same `anilist_anime_<id>` id whichever site
 * its owner uses, and a mixed room matches shows by the same folds it always
 * has. The fact generator runs its media through here too, so the pack groups
 * and names a franchise exactly the way an import does.
 */
export function toListEntry(media, status = null) {
  return {
    id: media.id,
    title: media.title?.english || media.title?.romaji || `Untitled #${media.id}`,
    coverImageUrl: media.coverImage?.large || '',
    status,
    format: media.format ?? null,
    startDate: media.startDate ?? null,
    // The numeric axes AniRank ranks by. Nullable on purpose: an unaired or
    // obscure show genuinely has no averageScore, and a null has to survive
    // to the deck builder so it can drop the item rather than sort it as 0.
    episodes: media.episodes ?? null,
    averageScore: media.averageScore ?? null,
    popularity: media.popularity ?? null,
    // Facts about the show rather than numbers to rank it by. Same nullable
    // contract as the axes above — a consumer must read a missing value as
    // "this show cannot be asked about", never as a default.
    duration: media.duration ?? null,
    source: media.source ?? null,
    season: media.season ?? null,
    seasonYear: media.seasonYear ?? null,
    // isMain filters the connection down to the animation studio, so
    // nodes[0] is what "who made this" means. The unfiltered connection also
    // carries producers and licensors, which no clue is ever asking for.
    studio: media.studios?.nodes?.[0]?.name ?? null,
    relatedIds: seasonRelatedIds(media),
  };
}

export const trimDesc = (desc = '') => {
  const t = (desc || '')
    .replace(/~!.*?!~/gs, '')                    // strip spoiler tags
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1') // [text](url) → text
    .replace(/<br\s*\/?>/gi, ' ')                // <br> tags
    .replace(/&quot;/g, '"')                     // HTML entities
    .replace(/&#039;/g, "'")                     // HTML entities
    .replace(/&amp;/g, '&')                      // HTML entities
    .replace(/__(.*?)__/g, '$1')                 // __bold__ → plain
    .replace(/\*\*(.*?)\*\*/g, '$1')             // **bold** → plain
    .replace(/\(Source:[^)]*\)/gi, '')           // (Source: ...) attribution
    .replace(/^[^.!?\n]*?\b[A-Z][\w\s]+:[^\n]*(\n|$)/gm, '') // stat/label lines (e.g. Height:, Affiliation:)
    .replace(/\n+/g, ' ')                        // newlines → space
    .replace(/\s{2,}/g, ' ')                     // collapse extra spaces
    .trim();
  if (t.length <= 280) return t;
  const cut = t.slice(0, 280);
  const lastSentence = cut.search(/[^.!?]*$/);
  return cut.slice(0, lastSentence).trim();
};

// AniList's name.full is a ROMANIZATION, so descriptor-style characters arrive
// as romaji ("Kyouryuu no Hime") instead of their English name ("Princess of
// the Klaxosaurs"), which lives only in name.alternative. This prefers the
// English alternative, but ONLY when the romaji is clearly a Japanese
// descriptor — a kanji native name plus a romaji particle or title-noun. A real
// name like "Light Yagami" has neither marker and is always left untouched.
// Verified against 16 popular shows: 8/8 real cases fixed, 0 false positives.

const hasKanji = (s) => /[㐀-鿿]/.test(s || '');
const isAsciiish = (s) => /^[\x20-\x7e]+$/.test(s || '');

// Romaji particles ("... no ...", "... na ...") and title-nouns that only show
// up when name.full is a descriptor rather than a person's name.
const JP_PARTICLE = /\b(no|na|wa|ga|ni|wo|to|de)\b/i;
const JP_TITLE_WORD = new RegExp(
  '\\b(hime|hakase|sensei|sama|san|kun|chan|ou|joou|shuseki|fukushuseki|josei|'
  + 'dansei|otona|kodomo|shounen|shoujo|otoko|onna|kaichou|buchou|shishou|senpai|'
  + 'kouhai|obaasan|ojiisan|okaasan|otousan|oniisan|oneesan|hakushaku|joshi|'
  + 'danshi|tenshi|akuma|kami|ryuu|neko|inu|kimi)\\b',
  'i'
);

// AniList mixes machine tags ("Code:001") and code numbers ("015") into the
// alternative-names array — take the first entry that reads as a real English
// name (plain ASCII, has letters, not a Code:/number tag).
function pickEnglishAlternative(alternatives = []) {
  return (alternatives ?? []).find((raw) => {
    const t = (raw || '').trim();
    return t
      && isAsciiish(t)
      && /[a-z]/i.test(t)
      && !/^code[:\s]/i.test(t)
      && !/^\d/.test(t);
  }) ?? null;
}

// Chooses the display name for one AniList name object, applying the
// romaji→English substitution described above. Exported for testing.
export function preferEnglishName(name) {
  const full = name?.full ?? '';
  const looksDescriptor = hasKanji(name?.native)
    && (JP_PARTICLE.test(full) || JP_TITLE_WORD.test(full));
  if (!looksDescriptor) return full;
  return pickEnglishAlternative(name?.alternative) ?? full;
}

// Higher roles first: a merged edge takes the best role any season gave it.
const ROLE_RANK = { MAIN: 0, SUPPORTING: 1, BACKGROUND: 2 };
const roleRank = (role) => ROLE_RANK[role] ?? 3;

// Combines the character edges of several seasons of one show into a single
// deduped edge list, keyed by AniList character id. A character takes the best
// role any season gave them — MAIN in any season is MAIN overall (a season-2
// supporting role shouldn't demote a lead), and SUPPORTING in one beats
// BACKGROUND in another. That used to be "MAIN, else whatever came first", which
// made the result depend on edge ORDER: a character listed BACKGROUND deep in
// season 1 and SUPPORTING in season 2 was dropped if season 1's later pages had
// been fetched and kept if not — and utils/castPaging.js fetches fewer pages
// precisely so that ought not to matter (its equivalence test is what found
// this). The highest favourites count across seasons is kept so the SUPPORTING
// favourites cutoff and the maxCharacters sort stay stable. Later duplicates
// otherwise defer to the first edge seen.
export function mergeCharacterEdges(edgeGroups) {
  const byId = new Map();
  for (const edges of edgeGroups ?? []) {
    for (const edge of edges ?? []) {
      const id = edge?.node?.id;
      if (id == null) continue;
      const existing = byId.get(id);
      if (!existing) {
        byId.set(id, { ...edge, node: { ...edge.node } });
        continue;
      }
      if (roleRank(edge.role) < roleRank(existing.role)) existing.role = edge.role;
      const favourites = edge.node.favourites ?? 0;
      if (favourites > (existing.node.favourites ?? 0)) existing.node.favourites = favourites;
    }
  }
  return [...byId.values()];
}

// Sortable number for an AniList FuzzyDate — a local copy of franchise.js's
// airDateKey, kept here so this module stays importable on its own. Missing
// parts sort last so a dateless entry never wins an "earliest" comparison.
const airDateKey = (d) => (d?.year ?? 9999) * 10000 + (d?.month ?? 99) * 100 + (d?.day ?? 99);

/**
 * Folds one franchise group's members into the per-show facts a profile stores.
 *
 * A group is ONE card in AniRank, so each field needs a rule for which season
 * speaks for the whole franchise, and they are deliberately not all the same:
 *
 *   startDate  earliest member — a franchise debuted when its first season did,
 *              which is also what blind ranking by year is asking about.
 *   season     earliest member too, for a reason stronger than symmetry: these
 *   seasonYear name the same debut startDate does, so folding them from the
 *              canonical member instead lets one card answer "2013" and
 *              "SPRING 2019" at once — two facts that contradict each other.
 *   episodes   summed — the card stands for every season, so its length is all
 *              of them. Null only when no member reports a count at all, since
 *              a partial sum still beats dropping the show from the axis.
 *   duration   canonical — it is per-episode, so summing it the way episodes is
 *              summed would invent a number that describes nothing.
 *   the rest   the canonical member (group.key), the flagship entry that already
 *              gives the group its title and cover.
 *
 * Returns only keys it actually has, so callers can spread it without writing
 * nulls over data an earlier import stored.
 */
export function summarizeGroupStats(group) {
  const members = group?.members ?? [];
  if (!members.length) return {};

  const canonical = members.find((m) => m.id === group.key) ?? members[0];
  const earliest = members.reduce(
    (best, m) => (airDateKey(m.startDate) < airDateKey(best.startDate) ? m : best),
    members[0]
  );

  const counted = members.filter((m) => Number.isFinite(m.episodes));
  const episodes = counted.length
    ? counted.reduce((sum, m) => sum + m.episodes, 0)
    : null;

  const stats = {
    coverImageUrl: group.coverImageUrl || canonical.coverImageUrl || '',
    startDate: earliest.startDate ?? null,
    episodes,
    averageScore: canonical.averageScore ?? null,
    popularity: canonical.popularity ?? null,
    format: canonical.format ?? null,
    studio: canonical.studio ?? null,
    source: canonical.source ?? null,
    duration: canonical.duration ?? null,
    season: earliest.season ?? null,
    seasonYear: earliest.seasonYear ?? null,
  };

  return Object.fromEntries(Object.entries(stats).filter(([, v]) => v != null && v !== ''));
}

// Whether one edge is a character an import keeps: every MAIN, plus SUPPORTING
// at or above the favourites threshold. Exported because utils/castPaging.js
// decides when to stop paging by counting exactly these — a second copy of the
// rule there could stop on a count this filter would not keep.
export function isWantedCharacter(edge, { minSupportingFavourites = 100, mainOnly = false } = {}) {
  return edge.role === 'MAIN'
    || (!mainOnly && edge.role === 'SUPPORTING' && (edge.node?.favourites ?? 0) >= minSupportingFavourites);
}

// Filters AniList character edges down to MAIN + high-favourite SUPPORTING,
// optionally caps the result (sorted by favourites) and maps into the shape
// normalizeCharacter (src/shared/utils/character.js) already expects.
export function filterAndMapCharacterEdges(edges, {
  minSupportingFavourites = 100,
  mainOnly = false,
  maxCharacters = Infinity,
  genres = [],
} = {}) {
  const filtered = edges.filter((e) => isWantedCharacter(e, { minSupportingFavourites, mainOnly })
    && !isGenericName(e.node?.name?.full));

  const capped = Number.isFinite(maxCharacters) && filtered.length > maxCharacters
    ? [...filtered].sort((a, b) => (b.node.favourites ?? 0) - (a.node.favourites ?? 0)).slice(0, maxCharacters)
    : filtered;

  return capped.map(e => ({
    id: `anilist_${e.node.id}`,
    name: preferEnglishName(e.node.name),
    role: e.role === 'MAIN' ? 'Main' : 'Supporting',
    gender: e.node.gender ?? 'Unknown',
    imageUrl: e.node.image?.large ?? '',
    description: trimDesc(e.node.description),
    // Kept, not just used-and-dropped: it is already the value the cutoff above
    // and the maxCharacters sort run on, and it is the only per-character number
    // a saved profile can carry — AniRank's "least → most favourited" axis is
    // exactly this field, so discarding it would mean a network call per round.
    favourites: e.node.favourites ?? 0,
    genres,
  }));
}
