import { useShowGuessRoom } from '../../../shared/showGuess/useShowGuessRoom';
import { dealFrames } from '../services/dealFrames';

// AniFrame's online room: the shared "name the show" room
// (shared/showGuess/useShowGuessRoom.js) with AniFrame's saved-room key and its
// deal. The round itself — the buzz race, the simultaneous submit, the
// synchronized start, departures — is the shared hook's.
//
// The host deals and the round goes into state/, frame links and answers
// alike: every phone must load the same picture, so every phone needs its URL,
// and a title is one step from a URL's show. It is AniTune's concession, made
// for the same reason (its src/games/anitune/CLAUDE.md), and a player reading
// room data mid-game is cheating at a party game among friends.

// Which room this device is in, so a refresh drops the player straight back in.
const ROOM_KEY = 'aniframe_online_room';

// Module-level, so its identity is stable across renders (the shared hook's
// startGame depends on it).
async function deal(players, settings, onProgress) {
  const { round, message } = await dealFrames(players, settings, { onProgress });
  return { round, message };
}

export function useAniFrameRoom() {
  return useShowGuessRoom({
    storageKey: ROOM_KEY,
    deal,
    orphanMessage: 'The host left while dealing frames — start the game again when you’re ready.',
  });
}
