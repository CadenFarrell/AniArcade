import { games } from '../../hub/registry';

// The games one player can start on this device. A new player alone with the
// arcade opens the first tile (AniGuess, two players at least), seats only
// themselves, and meets "Needs 2 players" with nothing pointing anywhere else —
// the first visit's dead end. Every local roster in a crowd game names these
// instead (LocalRoster's `minPlayers`, AniGuess's own roster).
//
// A list of ids here rather than a `solo` flag on each descriptor, so this one
// file is the whole fact; soloGames.test.js checks it against the games' own
// minimums, so it cannot claim a crowd game. Online is another matter (AniName
// and AniOut need two in a room), which is why only local rosters say it.
export const SOLO_GAME_IDS = ['anitune', 'anirank', 'aniquiz', 'aniout', 'aniname', 'aniframe'];

/** "AniTune, AniRank, … and AniFrame play solo", in menu order. */
export function soloGamesLine() {
  const titles = games.filter((g) => SOLO_GAME_IDS.includes(g.id)).map((g) => g.title);
  const list = titles.length > 1 ? `${titles.slice(0, -1).join(', ')} and ${titles.at(-1)}` : titles[0];
  return `Playing on your own? ${list} play solo.`;
}
