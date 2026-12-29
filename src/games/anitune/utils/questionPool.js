// Pure helpers for turning players' anime lists into a pool of AniTune
// questions. No network and no imports beyond title normalisation, so the
// filtering rules can be exercised directly.
//
// Which shows are eligible, and which other shows a guess could be confused
// with, is not AniTune's alone: it moved to shared/showGuess/showPool.js when
// AniFrame needed the same answers, and is re-exported here so AniTune's
// callers and tests keep one import site. What stays is the audio half.
import { shuffle } from '../../../shared/utils/random';
import { lookalikeIndex, releaseYear } from '../../../shared/showGuess/showPool';

export {
  YEAR_MIN, YEAR_MAX, yearRangeIsOpen, eligibleEntries, getEligibleAnimeList, eligibleCount, hasSharedAnime,
  lookalikeIndex,
} from '../../../shared/showGuess/showPool';

// Re-exported so this module's own callers and tests keep one import site;
// the implementation moved to shared/ when AniRank needed it too.
export { shuffle };

// Where in a song a clip starts, as a fraction of the playable range. Both clip
// players map fraction -> seconds the same way, so this is the only place the
// choice is made.
//
// 'random' avoids the first fifth deliberately: the opening seconds of a theme
// are often silence or a fade-in, which is a clip of nothing. Someone who picks
// 'start' has asked for exactly that stretch, so they get 0 and no fudging.
export const SAMPLE_POINTS = [
  { id: 'random', label: 'Random', blurb: 'Anywhere in the middle of the song.' },
  { id: 'start', label: 'From the start', blurb: 'The intro. It’s the easiest, because everyone knows it.' },
  { id: 'middle', label: 'The middle', blurb: 'Straight into the chorus, usually.' },
];
export const DEFAULT_SAMPLE_POINT = 'random';

function sampleFraction(samplePoint, rng) {
  if (samplePoint === 'start') return 0;
  if (samplePoint === 'middle') return 0.5;
  return 0.2 + rng() * 0.5;
}


/**
 * Picks the audio to use for one theme.
 *
 * A theme can have several entries (alternate versions, tied to different
 * episode ranges) and each entry several videos. Prefer the lowest version
 * number — the original.
 *
 * **It deliberately ignores each entry's `spoiler` and `nsfw` flags.** Those
 * describe the entry's *video*, and AnimeThemes is a video archive where the
 * .ogg is a derived asset — so the flags say nothing about the sound. The proof
 * is in the data: Bakemonogatari ED1 has three entries with different `spoiler`
 * values all pointing at the identical `Bakemonogatari-ED1.ogg`. A flag that
 * separates byte-identical audio is not describing audio.
 *
 * This used to filter on them, on the reasoning that "a quiz shows these
 * unprompted" — which was true of a video quiz and was never true of this one.
 * Measured over 71 themes, the filter dropped 8 of them (11%) to no playable
 * song at all, Kill la Kill's "Sirius" among them, and changed which audio file
 * was chosen in exactly **zero** cases. It could only ever subtract.
 *
 * If AniTune ever renders video, the flags become meaningful again and belong on
 * whatever picks the video — not here.
 */
export function pickAudioForTheme(theme) {
  const entries = [...(theme?.animethemeentries || [])]
    .sort((a, b) => (a.version ?? 1) - (b.version ?? 1));

  for (const entry of entries) {
    for (const video of entry.videos || []) {
      if (video?.audio?.link) return { link: video.audio.link, entry, video };
    }
  }
  return null;
}

// A song's performers, as plain names. AnimeThemes returns an artists array on
// the song when asked for it in the include; a theme with none (a lot of older
// entries, and anything credited to the show itself) yields an empty array
// rather than null, so the reveal has one shape to render.
function artistNames(song) {
  return (song?.artists || []).map((a) => a?.name).filter(Boolean);
}

/**
 * Flattens resolved anime + their fetched themes into playable questions.
 *
 * `resolvedAnime` is [{ entry, resolved, themes, owners }] where `entry` is the
 * profile anime entry, `resolved` is the AnimeThemes match, `themes` is that
 * anime's animethemes array, and `owners` names the players whose lists it came
 * from.
 */
export function buildQuestionPool(resolvedAnime, {
  includeOpenings = true,
  includeEndings = true,
} = {}) {
  const questions = [];

  for (const { entry, resolved, themes, owners } of resolvedAnime) {
    if (!resolved || !themes?.length) continue;

    for (const theme of themes) {
      if (theme.type === 'OP' && !includeOpenings) continue;
      if (theme.type === 'ED' && !includeEndings) continue;

      const audio = pickAudioForTheme(theme);
      if (!audio) continue;

      questions.push({
        id: `${resolved.slug}:${theme.slug}`,
        // The answer is judged against the player's own title, so the guess
        // input can autocomplete from their list rather than romaji they may
        // never have seen.
        animeTitle: entry.title,
        displayTitle: resolved.name,
        slug: resolved.slug,
        themeSlug: theme.slug,
        type: theme.type,
        sequence: theme.sequence,
        songTitle: theme.song?.title || null,
        artists: artistNames(theme.song),
        audioUrl: audio.link,
        // Prefer the stored profile art over anything else: it costs no extra
        // request, and it is the image the player already associates with the
        // show from every other screen in the arcade.
        coverImageUrl: entry.coverImageUrl || null,
        // The year AnimeThemes has, falling back to the profile's own stat —
        // an older profile may carry a date for a show AnimeThemes dates as
        // null, and vice versa.
        year: resolved.year ?? releaseYear(entry),
        owners: owners ?? [],
      });
    }
  }

  return questions;
}

/**
 * Builds the round list. Caps how many questions come from any one anime so a
 * 25-theme show like Naruto cannot swallow the round.
 *
 * `recent` (question ids) is what this device played in its last few games: those
 * songs are dealt last, so they come back only when the lists run short.
 *
 * Every question is stamped with its own `clipFraction`. That used to be done by
 * the online host alone, while local play let ClipPlayer roll its own offset on
 * every mount — so a local replay could land somewhere else, and the sample-point
 * setting had nowhere to take effect. Dealing it here gives both paths one
 * answer: the clip is a property of the question, not of the player rendering it.
 */
export function pickRound(questions, {
  count = 10,
  maxPerAnime = 2,
  samplePoint = DEFAULT_SAMPLE_POINT,
  // The shows a partial guess must not also fit: the questions themselves,
  // unless the deal drew them from a larger pool (the popular pool's sample).
  lookalikePool = questions,
  recent = null,
  rng = Math.random,
} = {}) {
  const perAnime = new Map();
  const picked = [];
  const freshFirst = () => {
    const mixed = shuffle(questions, rng);
    return recent?.size
      ? [...mixed.filter((q) => !recent.has(q.id)), ...mixed.filter((q) => recent.has(q.id))]
      : mixed;
  };

  for (const question of freshFirst()) {
    const used = perAnime.get(question.slug) || 0;
    if (used >= maxPerAnime) continue;
    perAnime.set(question.slug, used + 1);
    picked.push(question);
    if (picked.length >= count) break;
  }

  // If the cap left us short (few shows, many themes), top up ignoring it
  // rather than returning a stunted round.
  if (picked.length < count) {
    const chosen = new Set(picked.map((q) => q.id));
    for (const question of freshFirst()) {
      if (chosen.has(question.id)) continue;
      picked.push(question);
      chosen.add(question.id);
      if (picked.length >= count) break;
    }
  }

  const lookalikesFor = lookalikeIndex(lookalikePool);
  return picked.map((q) => ({
    ...q,
    clipFraction: sampleFraction(samplePoint, rng),
    lookalikes: lookalikesFor(q),
  }));
}
