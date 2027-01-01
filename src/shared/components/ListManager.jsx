import { useState } from 'react';
import { useProfileStore } from '../context/profileContext';
import AnimeSearch from './AnimeSearch';
import ListImport from './ListImport';
import RenameProfile from './RenameProfile';
import SettingHelp from './SettingHelp';
import { Button, Field, Icon, Select } from '../ui';
import { useConfirm } from '../hooks/useConfirm';

// `className` carries the top padding, because the two callers genuinely differ:
// AniGuess renders its own back/player-switcher header above this and needs only
// a small gap (`pt-4`), while the hub renders nothing above it but the fixed top
// bar and needs to clear that. It is a prop rather than a baked-in default
// plus an override because two conflicting Tailwind `pt-` utilities on one element
// resolve by CSS source order, not by the order they appear in the attribute.
//
// `onRenamed(newId)` and `games` come from the hub alone, and bring the Rename
// button with them: AniGuess opens this page mid-game, over a table seated by id.
export default function ListManager({ profile, onProfileUpdated, onRenamed = null, games = [], className = '' }) {
  // Through the store, not useProfile directly: an edit here has to reach the
  // hub's profile chip and any game holding the same profile, which a bare
  // localStorage write does not do.
  const { saveProfile, nameStyle, setNameStyle } = useProfileStore();
  const hasProfile = Boolean(profile);
  const [expandedAnime, setExpandedAnime] = useState(null);
  const { ask, dialog } = useConfirm();
  const [importing, setImporting] = useState(false);
  const [renaming, setRenaming] = useState(false);

  // A show's contents are AniList's, not the player's: there is no way to type
  // a show or a character in by hand (see AnimeSearch for why), and none to
  // trim a cast either — the place to change a list is the tracker, then
  // Update my list. What stays is deleting a whole show, because an update only ever
  // ADDS (ListImport's "Replace my list" starts the whole list over): a show dropped on the tracker, a searched show added by mistake, or a
  // hand-made entry from before all this would otherwise be there for good.
  // Hand-made entries saved before the change are still listed; nothing
  // migrates them.
  const saveUpdatedProfile = (updatedProfile) => {
    saveProfile(updatedProfile);
    onProfileUpdated(updatedProfile);
  };

  const deleteAnime = (animeId) => {
    const title = profile.animeList.find((a) => a.id === animeId)?.title;
    ask({
      title: title ? `Delete ${title}?` : 'Delete this show?',
      message: 'Its characters go with it. To get it back, search for it here or update your list.',
      confirmLabel: 'Delete show',
      cancelLabel: 'Keep',
      onConfirm: () => saveUpdatedProfile({
        ...profile,
        animeList: profile.animeList.filter((a) => a.id !== animeId),
      }),
    });
  };

  // Reachable if a caller navigates here without picking a player first —
  // render an empty state rather than crashing on profile.animeList.
  if (!hasProfile) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-6">
        <p className="text-center text-lg text-fg-helper">Pick a player to edit their list.</p>
      </div>
    );
  }

  return (
    // Not a <Screen>: the head-room above this body is the caller's call — see
    // the note on `className` at the top of the file.
    <div className={`mx-auto min-h-dvh max-w-2xl px-5 pb-8 sm:px-6 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 font-display text-3xl font-extrabold text-fg-strong [overflow-wrap:anywhere]">{profile.name}&apos;s Anime List</h2>
        {onRenamed && (
          <Button variant="secondary" size="sm" className="flex-shrink-0" onClick={() => setRenaming(true)}>Rename</Button>
        )}
      </div>
      <p className="mb-6 text-sm text-fg-subtle">
        {profile.animeList.length} anime, {profile.animeList.reduce((n, a) => n + a.characters.length, 0)} characters
      </p>

      {/* Whole list from a tracker. The one thing to do here with no list. */}
      <Button
        variant={profile.animeList.length ? 'neutral' : 'primary'}
        size={profile.animeList.length ? 'md' : 'lg'}
        className="mb-4"
        onClick={() => setImporting(true)}
      >
        {profile.animeList.length ? 'Update my list' : 'Add my list'}
      </Button>

      {/* One show at a time */}
      <AnimeSearch profile={profile} onAdded={saveUpdatedProfile} />

      {renaming && (
        <RenameProfile profile={profile} games={games} onRenamed={onRenamed} onClose={() => setRenaming(false)} />
      )}

      {importing && (
        <ListImport
          profile={profile}
          onClose={() => setImporting(false)}
          onImported={(mergedProfile) => {
            saveUpdatedProfile(mergedProfile);
            setImporting(false);
          }}
        />
      )}

      {/* The device's, not this list's: everyone playing on it reads one name. */}
      <Field label="Character names" htmlFor="name-style" className="mb-2">
        <Select id="name-style" value={nameStyle} onChange={(e) => setNameStyle(e.target.value)}>
          <option value="english">English way (Ash Ketchum, Light Yagami)</option>
          <option value="japanese">Japanese way (Satoshi, Yagami Light)</option>
        </Select>
      </Field>
      <SettingHelp className="mb-6">
        Changes names, and which part comes first. Online, everyone sees the names the host picked.
      </SettingHelp>

      {/* Anime List */}
      {profile.animeList.length === 0 ? (
        <div className="py-16 text-center text-fg-subtle">
          <p className="text-lg">No shows yet. Add your list, or search for a show.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {profile.animeList.map((anime) => (
            <div key={anime.id} className="card-pop overflow-hidden">
              {/* Anime Header */}
              <div className="flex items-center justify-between px-5 py-4">
                <button
                  onClick={() => setExpandedAnime(expandedAnime === anime.id ? null : anime.id)}
                  className="focus-pop flex-1 rounded-pop-sm text-left"
                >
                  <span className="font-display text-lg font-extrabold text-fg-strong">{anime.title}</span>
                  <span className="ml-2 text-sm text-fg-subtle">
                    {anime.characters.length === 0 ? 'No characters' : `${anime.characters.length} character${anime.characters.length !== 1 ? 's' : ''}`}
                  </span>
                  <span className="ml-2 text-fg-subtle">{expandedAnime === anime.id ? '▲' : '▼'}</span>
                </button>
                <button
                  onClick={() => deleteAnime(anime.id)}
                  aria-label={`Delete ${anime.title}`}
                  className="focus-pop ml-4 grid h-11 w-11 place-items-center rounded-pop-sm text-fg-icon hover:text-pop-red"
                >
                  <Icon name="trash" />
                </button>
              </div>

              {/* Expanded: Characters */}
              {expandedAnime === anime.id && (
                <div className="space-y-2 border-t border-line px-5 py-4">
                  {anime.characters.length === 0 && (
                    <p className="py-2 text-center text-sm text-fg-subtle">No characters yet</p>
                  )}

                  {anime.characters.length > 0 && (
                    <ul>
                      {anime.characters.map((char) => (
                        <li key={char.id} className="border-b border-line-soft py-2 text-fg-strong last:border-0">
                          {char.name}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {dialog}
    </div>
  );
}
