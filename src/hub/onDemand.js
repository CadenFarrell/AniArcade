import { lazyGame } from '../shared/utils/lazyGame';
import { prefersStill } from '../shared/utils/motion';

// The hub's views and dialogs that load on demand, like a game. lazyGame is
// not only for games: it is the memoized, retrying import with the `gameLoad`
// tag ErrorBoundary reads, so a chunk that never arrives is "Couldn't load",
// with Reload, rather than a crash.
//
// Each is one a visit may never open, and together they were most of what the
// startup budget had left. The record page went first (2026-11-16, ~3 KB). On
// 2026-12-06 the budget stood at 119.7 of 120 KB, and the profile screens
// followed: the picker, the list editor and the first-visit welcome are the
// three ways into ListImport, by far the largest file the hub carried, and
// AniList's import code behind it (119.71 to 102.83 KB). The four dialogs off
// the footer and the rules sheet came with them (to 100.05), though the hub's
// notes had kept Privacy eager when loading it alone split `shared/ui` into an
// extra preloaded chunk: measured together they save 2.8 KB, and the one
// chunk the entry still preloads is the sound engine. Caden chose to move all
// of them and to lower the limit to keep the gain (.size-limit.js).
//
// HubScreen preloads every one at idle with the games (preloadGames' `also`),
// so a tap almost never waits, and offline each is in the service worker's
// cache with them. HubScreen.test.jsx preloads them in beforeAll, for the
// reason it preloads the games.
export const RecordScreen = lazyGame(() => import('./RecordScreen'));
export const FriendsScreen = lazyGame(() => import('./FriendsScreen'));
export const GameInvite = lazyGame(() => import('./GameInvite'));
export const ProfilePicker = lazyGame(() => import('../shared/components/ProfilePicker'));
export const ListManager = lazyGame(() => import('../shared/components/ListManager'));
export const WelcomeModal = lazyGame(() => import('./WelcomeModal'));
export const TrophyTip = lazyGame(() => import('./TrophyTip'));
export const KachiTour = lazyGame(() => import('./KachiTour'));

export const CreditsModal = lazyGame(() => import('./CreditsModal'));
export const PrivacyModal = lazyGame(() => import('./PrivacyModal'));
export const FeedbackModal = lazyGame(() => import('../shared/components/FeedbackModal'));
export const HowToSheet = lazyGame(() => import('../shared/components/HowToSheet'));

// The tile that flies between the menu and a game. Not a lazy component: it is decoration, so a
// change of scene uses it if it is here (`View`) and goes without if not, and never waits or fails.
export const SceneGhost = {
  View: null,
  // Whether a change of scene now is drawn, and so makes its own sounds in place of a click.
  drawn: () => SceneGhost.View && !prefersStill(),
  preload: () => import('./SceneGhost').then((m) => { SceneGhost.View = m.default; }),
};

export const HUB_VIEWS = [
  SceneGhost, { preload: () => import('./surpriseRun') },
  { preload: () => import('../shared/components/SettingsPanel') },
  RecordScreen, FriendsScreen, GameInvite, ProfilePicker, ListManager, WelcomeModal, TrophyTip, KachiTour, CreditsModal, PrivacyModal, FeedbackModal, HowToSheet,
];
