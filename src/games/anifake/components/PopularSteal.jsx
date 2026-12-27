import { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_STEAL_LEN } from '../rules';
import { StartBar } from '../../../shared/components/SetupLayout';
import { useStillsIndex } from '../../../shared/hooks/useStillsIndex';
import { loadPopularCast } from '../../../shared/services/popularCast';
import { popularShows } from '../../../shared/showGuess/popularPool';
import { rankSuggestions } from '../../../shared/utils/guessSuggest';
import { Avatar, Button, Card, GhostButton, Input } from '../../../shared/ui';
import Combobox from '../../../shared/ui/Combobox';

/**
 * The caught fake's one guess in the "Any popular show" pool: find the show,
 * then tap one of its main characters (Caden, 2026-12-22). The usual search box
 * is built from the table's lists, which never hold the answer here, and one
 * over every popular show's cast would be hundreds of files.
 *
 * The shows are filtered by the round's own dials (`popular`) and the cast comes
 * from the loader the deal uses, so the dealt character can always be reached.
 * "Type it instead" is on screen from the start: a fake may know the name and
 * not the show, and it is the way out when a pack will not load.
 */
export default function PopularSteal({ popular, onSteal }) {
  const { popularity, yearFrom, yearTo } = popular;
  const index = useStillsIndex();
  // `name` and `series` are what rankSuggestions searches, so the other title
  // (romaji or English) finds a show too.
  const shows = useMemo(
    () => popularShows(index, { popularity, yearFrom, yearTo })
      .filter((s) => s.anilistId)
      .map((s) => ({ ...s, name: s.title, series: s.alt ?? '' })),
    [index, popularity, yearFrom, yearTo]
  );

  const [text, setText] = useState('');
  const [show, setShow] = useState(null);
  const [cast, setCast] = useState(null); // null while it loads
  const [picked, setPicked] = useState(null);
  const [freehand, setFreehand] = useState(false);
  const [typed, setTyped] = useState('');

  // The latest show asked for, so a slow cast cannot land under the next one.
  const wanted = useRef(null);
  useEffect(() => () => { wanted.current = null; }, []);

  const suggestions = useMemo(() => (show ? [] : rankSuggestions(shows, text, 8, { titles: true })), [shows, text, show]);
  const guess = freehand ? typed.trim() : picked?.name ?? '';

  const search = (value) => {
    wanted.current = null;
    setText(value);
    setShow(null);
    setCast(null);
    setPicked(null);
  };

  const openShow = async (next) => {
    search(next.title);
    setShow(next);
    wanted.current = next;
    const [loaded] = await loadPopularCast([next]);
    if (wanted.current === next) setCast(loaded?.characters ?? []);
  };

  return (
    <>
      <p className="mb-3 text-center text-lg text-fg-body">Who was everyone talking about?</p>

      <Card padding="lg" className="mb-6 w-full">
        {freehand ? (
          <>
            <Input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && guess) onSteal(guess, true); }}
              placeholder="Their full name…"
              maxLength={MAX_STEAL_LEN}
              aria-label="The character you think they were describing"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="text-lg"
            />
            <p className="mt-3 text-base text-fg-subtle">
              Use their full name. Capitals and accents don&apos;t matter.
            </p>
            <GhostButton className="mt-3" onClick={() => setFreehand(false)}>Search by show instead</GhostButton>
          </>
        ) : (
          <>
            <Combobox
              value={text}
              onChange={search}
              suggestions={suggestions}
              onSelect={openShow}
              optionKey={(option) => option.key}
              renderOption={(option) => (
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-fg-strong">{option.title}</p>
                  {option.alt && <p className="truncate text-xs text-fg-subtle">{option.alt}</p>}
                </div>
              )}
              placeholder="Search a show…"
              ariaLabel="The show you think they are from"
              autoFocus
            />

            {!show && (
              <p className="mt-3 text-base text-fg-subtle">
                {index === null
                  ? 'The list of shows didn’t load. Type the character’s name instead.'
                  : 'Find the show, then pick one of its main characters.'}
              </p>
            )}
            {show && !cast && <p role="status" className="mt-4 text-base text-fg-subtle">Loading characters…</p>}
            {show && cast?.length === 0 && (
              <p role="status" className="mt-4 text-base text-fg-helper">
                No characters found for this show. Try another, or type the name instead.
              </p>
            )}
            {show && cast?.length > 0 && (
              <div role="group" aria-label={`Main characters of ${show.title}`} className="mt-4 space-y-3">
                {cast.map((char) => (
                  <button
                    key={char.id}
                    type="button"
                    aria-pressed={picked?.id === char.id}
                    onClick={() => setPicked(char)}
                    className={`btn-pop focus-pop flex w-full items-center gap-4 border-line-strong px-4 py-3 text-left text-lg
                      ${picked?.id === char.id ? 'bg-pop-teal text-paper' : 'bg-surface text-fg-strong'}`}
                  >
                    {/* Hidden: the "?" a missing portrait leaves would be read
                        as part of the button's name. */}
                    <span aria-hidden="true"><Avatar src={char.imageUrl} alt="" size="sm" /></span>
                    <span className="min-w-0">{char.name}</span>
                  </button>
                ))}
              </div>
            )}

            <GhostButton className="mt-3" onClick={() => setFreehand(true)}>Type it instead</GhostButton>
          </>
        )}
      </Card>

      {/* Pinned, unlike the list pool's button: a show with a big main cast
          would push it a screen or more down, out of sight of the pick. */}
      <StartBar width="md" ready={Boolean(guess)} status="You only get one guess.">
        <Button variant="primary" size="lg" disabled={!guess} onClick={() => onSteal(guess, freehand)}>
          {guess ? `Lock in ${guess}` : 'Pick a character'}
        </Button>
      </StartBar>
    </>
  );
}
