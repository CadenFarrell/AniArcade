import { useMemo, useState } from 'react';
import { filterAnimeList } from '../utils/characterPool';
import { Avatar, Button, GhostButton, Icon, Input, useShowMore } from '../../../shared/ui';
import { BACK } from '../../../shared/hooks/useBrowserBack';

// Expandable anime list for hand-picking a character. Local assignment and
// online assignment had near-identical copies of this — the only real
// difference was the action button's label ("Pick" vs "Propose"), so the
// search box below lands in both flows without either caller changing.

// A show's poster beside its title, so a long list scans by picture. Safe HERE
// because the assignee is looking away while the table browses their list; the
// guesser's own "Peek at my anime list" (PeekPanel) stays titles only on
// purpose — a poster usually shows the main cast, which would show a lead their
// own face.
//
// Title first, art second (ClueCard's reasoning): only an AniList-hydrated
// import writes a coverImageUrl, so seed and hand-made shows have none and get
// no image at all rather than a grey box. A URL that fails (no signal, a dead
// CDN link) hides itself the same way instead of painting a broken-image icon.
// alt="" because the title beside it already names the show.
function Poster({ src }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-14 w-10 flex-shrink-0 rounded object-cover"
    />
  );
}

// How long the browse gets before "Show all", and how many search matches open
// by themselves. A list of 60 shows, or a search for "a" that opened every
// match's whole cast, was a long way down to the one character wanted; the
// rest are a tap away.
const SHOWS_BEFORE_FOLD = 12;
const SEARCH_OPEN = 3;

export default function AnimeBrowser({
  animeList,
  guesserName,
  sharedShowsOnly,
  actionLabel,
  onSelect,
  onBack,
  emptyMessage,
  // The popular pool's browse: shows arrive without their casts, and opening
  // one asks for it (hooks/usePopularCast). Search is then by show title, since
  // a cast nobody has loaded cannot be searched, and no match opens by itself,
  // which would fetch a file per keystroke.
  onOpenShow = null,
}) {
  const [expandedAnime, setExpandedAnime] = useState(null);
  const [query, setQuery] = useState('');

  const searching = query.trim().length > 0;
  const shown = useMemo(() => filterAnimeList(animeList, query), [animeList, query]);
  // A search lists every match (the closed ones are one row each), so only the
  // plain browse folds.
  const { isHidden, toggle } = useShowMore(searching ? 0 : shown.length, SHOWS_BEFORE_FOLD, { noun: 'shows' });
  // The first few matches open on their own; the rest are the usual accordion.
  const autoOpen = (i) => !onOpenShow && searching && i < SEARCH_OPEN;
  const toggleShow = (anime) => {
    const opening = expandedAnime !== anime.id;
    setExpandedAnime(opening ? anime.id : null);
    if (opening) onOpenShow?.(anime);
  };
  const searchLabel = onOpenShow ? 'Search shows' : 'Search shows or characters';

  return (
    <>
      <div className="mb-5 flex items-center gap-4">
        <GhostButton back={BACK.SAFE} onClick={onBack}>← Back</GhostButton>
        <h4 className="font-display text-2xl font-extrabold text-fg-strong">
          {onOpenShow ? 'Popular shows' : <>{guesserName}&apos;s Characters</>}
        </h4>
        {sharedShowsOnly && (
          <span className="ml-auto text-sm text-fg-subtle">Shared shows only</span>
        )}
      </div>

      {/* Nothing to search when the pool is empty, and emptyMessage below
          already explains why it is. */}
      {animeList.length > 0 && (
        <Input
          type="search"
          autoComplete="off" autoCorrect="off" spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`${searchLabel}…`}
          aria-label={searchLabel}
          className="mb-5"
        />
      )}

      {animeList.length === 0 && (
        <p className="py-10 text-center text-lg text-fg-helper">{emptyMessage}</p>
      )}

      {/* Distinct from emptyMessage: that one is about having no shared shows
          at all and carries setup advice that would be wrong here. */}
      {animeList.length > 0 && shown.length === 0 && (
        <p className="py-10 text-center text-lg text-fg-helper">
          No shows{onOpenShow ? '' : ' or characters'} match “{query.trim()}”.
        </p>
      )}

      {shown.map((anime, i) => (
        <div key={anime.id} className="mb-4" hidden={isHidden(i)}>
          {/* A search's first matches are already open, so their header drops
              the chevron and stops being a button rather than sitting there as
              a control that visibly does nothing. */}
          {autoOpen(i) ? (
            <div className="flex w-full items-center gap-3 rounded-pop-sm border-2 border-line-strong bg-surface px-5 py-3 text-left text-lg text-fg-strong">
              <Poster src={anime.coverImageUrl} />
              <span className="min-w-0">
                {anime.title}
                <span className="ml-2 font-sans font-normal text-fg-subtle">
                  ({anime.characters.length})
                </span>
              </span>
            </div>
          ) : (
            <button
              onClick={() => toggleShow(anime)}
              aria-expanded={expandedAnime === anime.id}
              className="btn-pop focus-pop flex w-full items-center gap-3 border-line-strong bg-surface px-5 py-3 text-left text-lg text-fg-strong"
            >
              <Icon name="chevron" className={`flex-shrink-0 transition-transform ${expandedAnime === anime.id ? 'rotate-90' : ''}`} />
              <Poster src={anime.coverImageUrl} />
              <span className="min-w-0">
                {anime.title}
                {anime.characters && (
                  <span className="ml-2 font-sans font-normal text-fg-subtle">
                    ({anime.characters.length})
                  </span>
                )}
              </span>
            </button>
          )}

          {(autoOpen(i) || expandedAnime === anime.id) && (
            <div className="mt-3 space-y-3 pl-2">
              {!anime.characters && (
                <p role="status" className="py-3 text-base text-fg-subtle">Loading characters…</p>
              )}
              {anime.characters?.length === 0 && (
                <p role="status" className="py-3 text-base text-fg-helper">No characters found for this show. Try another.</p>
              )}
              {anime.characters?.map((char) => (
                <div key={char.id} className="card-pop flex items-center gap-4 p-4">
                  <Avatar src={char.imageUrl} alt={char.name} size="md" />
                  <div className="min-w-0 flex-1 text-left">
                    <p className="truncate font-display text-lg font-extrabold text-fg-strong">
                      {char.name}
                    </p>
                    <p className="text-base text-fg-helper">
                      {[char.gender, char.role].filter(Boolean).join(', ')}
                    </p>
                    {char.ability && (
                      <p className="truncate text-sm text-fg-subtle">{char.ability}</p>
                    )}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="flex-shrink-0"
                    onClick={() => onSelect({ ...char, series: anime.title })}
                  >
                    {/* One per character, so it names whom: a cast of "Pick,
                        Pick, Pick" tells a screen reader nothing. */}
                    {actionLabel}<span className="sr-only"> {char.name}</span>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
      {toggle}
    </>
  );
}
