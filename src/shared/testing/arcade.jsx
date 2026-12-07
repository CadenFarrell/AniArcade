// Shared harness for component tests (`*.test.jsx`, jsdom). Not itself a test:
// it does not match vitest's include glob, so it only runs when a test imports it.
//
// It mounts what main.jsx mounts — the same providers in the same order — so a
// test exercises the tree a player actually gets rather than a screen in
// isolation that happens to be missing the context it reads.
import { render, screen } from '@testing-library/react';
import ErrorBoundary from '../components/ErrorBoundary';
import ProfileProvider from '../context/ProfileProvider';
import HelpDetailProvider from '../context/HelpDetailProvider';
import SoundProvider from '../context/SoundProvider';
import { profileIdFromName } from '../utils/profileStats';
import { markTitleSeen } from '../../hub/titleSeen';
import { HOWTO_KEY } from '../../hub/howToSeen';
import { games } from '../../hub/registry';

// `options` goes straight to RTL's render — the playtest bots pass a
// `container` per simulated device, so several arcades share one document —
// except `showTitle`. By default the tab is marked as past the title screen,
// the way a player mid-session is, so a test lands on the hub it is about;
// pass `showTitle: true` to test the title screen itself.
//
// `showHowTo` is the same idea for the rules sheet that opens by itself the
// first time each game is opened (hub/howToSeen.js): by default every game is
// marked as already explained, so a test that opens a game lands on its cover
// rather than on a dialog over it. Pass `showHowTo: true` to test the sheet.
export function renderArcade(ui, { showTitle = false, showHowTo = false, ...options } = {}) {
  if (!showTitle) markTitleSeen();
  if (!showHowTo) localStorage.setItem(HOWTO_KEY, JSON.stringify(games.map((g) => g.id)));
  return render(
    <ErrorBoundary>
      <ProfileProvider>
        <HelpDetailProvider>
          <SoundProvider>{ui}</SoundProvider>
        </HelpDetailProvider>
      </ProfileProvider>
    </ErrorBoundary>,
    options,
  );
}

// A profile big enough to clear every game's minimum pool (AniRank deals ten
// cards; AniWave's card modes want MIN_CARD_POOL), written in the STORED shape
// — the one AniList import persists — so it goes through normalizeProfile on
// the way in exactly as a real one would.
export function makeProfile(name, shows = 14) {
  const id = profileIdFromName(name);
  return {
    id,
    name,
    animeList: Array.from({ length: shows }, (_, i) => ({
      id: `${id}_anime_${i}`,
      title: `Test Show ${String.fromCharCode(65 + i)}`,
      startDate: { year: 2000 + i },
      episodes: 12 + i,
      averageScore: 60 + i,
      popularity: 1000 * (i + 1),
      characters: [0, 1].map((c) => ({
        id: `${id}_char_${i}_${c}`,
        name: `Hero${String.fromCharCode(65 + i)} ${c ? 'Rival' : 'Lead'}`,
        role: c ? 'SUPPORTING' : 'MAIN',
        gender: c ? 'Female' : 'Male',
        favourites: 100 * (i + 1) + c,
        genres: ['Action'],
      })),
    })),
  };
}

// Seeds localStorage the way a returning player's device looks: saved profiles
// plus a main one picked in the hub.
export function seedProfiles(profiles, activeId = profiles[0]?.id) {
  localStorage.setItem(
    'aniguess_profiles',
    JSON.stringify(Object.fromEntries(profiles.map((p) => [p.id, p])))
  );
  if (activeId) localStorage.setItem('aniarcade_active_profile', JSON.stringify(activeId));
}

// Opens every "More settings" fold on screen (shared/components/MoreSettings)
// that is closed. Only the closed ones: a fold stays open for as long as its
// screen does (it is no longer remembered across screens), so a test that
// calls this twice on one screen, or after opening one by hand, would shut it
// with a blind click.
export async function openMoreSettings(user) {
  for (const fold of screen.queryAllByRole('button', { name: /more settings/i })) {
    if (fold.getAttribute('aria-expanded') !== 'true') await user.click(fold);
  }
}
