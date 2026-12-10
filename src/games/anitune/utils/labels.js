// Display strings for a question, shared by the per-question reveal and the
// end-of-round recap.
//
// A module of its own rather than a helper inside one of the screens: both
// render the same facts about the same song, and a `.jsx` file that exported it
// would trip the react-refresh lint rule (components only). Being a `.js` module
// also means the vitest config picks up its tests.

/**
 * "Opening 2" / "Ending" / "Theme 3".
 *
 * The sequence is genuinely absent on a lot of entries — a show with one ED
 * stores null rather than 1 — so it is appended only when present. "Ending null"
 * shipped to screen once already.
 */
export function themeLabel(question) {
  const kind = question?.type === 'OP' ? 'Opening'
    : question?.type === 'ED' ? 'Ending'
      : 'Theme';
  return question?.sequence ? `${kind} ${question.sequence}` : kind;
}

// "Opening 2 · 2020", dropping either half when it is missing rather than
// leaving a stranded separator.
export function themeAndYear(question) {
  return [themeLabel(question), question?.year].filter(Boolean).join(' · ');
}

/**
 * "give it back — Cö shu Nie", or just the song when nobody is credited.
 *
 * A great many older AnimeThemes entries carry no artist rows at all, and songs
 * performed by the show itself are frequently uncredited, so the empty case is
 * ordinary rather than exceptional.
 */
export function songCredit(question) {
  const song = question?.songTitle;
  const artists = question?.artists ?? [];
  if (!song) return artists.length ? artists.join(', ') : '';
  return artists.length ? `${song} — ${artists.join(', ')}` : song;
}

/**
 * What a deal that dealt nothing says, for the local setup screen and the
 * online lobby alike (one string, so they cannot disagree).
 *
 * Three different causes look identical from an empty round, and the old
 * message named only one: "N shows had no themes on AnimeThemes" was printed
 * on 2026-11-29 for a table whose every request had failed, so a pool of
 * hundreds of shows was blamed for an outage. A failed request now wins: when
 * the network let us down, the shows' song count is unknown, not zero.
 */
export function noSongsMessage({ unresolved = [], themeless = [], networkFailed = false, packFailed = false } = {}) {
  // The popular pool's show list is this site's own file, so its failure is
  // the connection, not AnimeThemes.
  if (packFailed) {
    return 'Couldn’t load the list of popular shows. Check the connection and try again.';
  }
  if (networkFailed) {
    return 'Couldn’t reach AnimeThemes, where the songs come from. Check the connection, or try again in a minute.';
  }
  const skipped = unresolved.length + themeless.length;
  return skipped
    ? `No playable songs found. ${skipped} show${skipped === 1 ? '' : 's'} had no themes on AnimeThemes.`
    : 'No playable songs found for these settings.';
}
