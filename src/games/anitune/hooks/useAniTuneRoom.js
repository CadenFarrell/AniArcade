import { useShowGuessRoom } from '../../../shared/showGuess/useShowGuessRoom';
import { prepareQuestions } from '../services/buildQuestions';
import { noSongsMessage } from '../utils/labels';

// AniTune's online room: the shared "name the show" room
// (shared/showGuess/useShowGuessRoom.js) with AniTune's saved-room key and its
// deal. Everything about the round itself — the buzz race, the simultaneous
// submit, the synchronized start, departures — is in the shared hook.

// Which room this device is in, so a refresh drops the player straight back into
// the game instead of the join screen. Firebase persists the anonymous uid, so
// the membership rules still pass.
const ROOM_KEY = 'anitune_online_room';

// The host's deal: match the table's shows to AnimeThemes and draw the songs.
// Module-level, so its identity is stable across renders (the shared hook's
// startGame depends on it).
async function dealSongs(players, settings, onProgress) {
  const { round, ...dealt } = await prepareQuestions(players, {
    pool: settings.pool,
    sharedSongsOnly: settings.sharedSongsOnly,
    includeOpenings: settings.includeOpenings,
    includeEndings: settings.includeEndings,
    popularity: settings.popularity,
    yearFrom: settings.yearFrom,
    yearTo: settings.yearTo,
    samplePoint: settings.samplePoint,
    maxPerAnime: settings.maxPerAnime,
    roundSize: settings.roundSize,
    showsOff: settings.showsOff,
    onProgress,
  });
  return { round, message: round.length ? null : noSongsMessage(dealt) };
}

export function useAniTuneRoom() {
  return useShowGuessRoom({
    storageKey: ROOM_KEY,
    deal: dealSongs,
    orphanMessage: 'The host left while finding songs — start the game again when you’re ready.',
  });
}
