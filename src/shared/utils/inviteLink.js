// An invite link: the arcade's address plus which game and which room, so a
// host can drop it in a group chat instead of reading five characters aloud.
//
//   https://…/?game=aniturf&join=ABCDE
//
// The game rides along because room codes are app-wide (every game shares
// rooms/{code}) and a room does not record which game it is — the link has to
// say which tile to open. Pure, so the parsing that decides what a stranger's
// URL may do is tested without a DOM.

export const GAME_PARAM = 'game';
export const JOIN_PARAM = 'join';
// A crew invite (the crew board, shared/utils/crew.js): `/?crew=ABCDE` opens
// the board with the code filled in. No game: a crew is not played in.
export const CREW_PARAM = 'crew';
// A friend's code (shared/utils/friends.js): `/?friend=ABCDE` opens the Friends
// page with it filled in.
export const FRIEND_PARAM = 'friend';

// useRoomCore's alphabet: no 0/O/1/I. A code outside it cannot name a room, so
// it is refused here rather than sent off to fail a lookup.
const CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;

export function buildInviteUrl(base, gameId, code) {
  const url = new URL('/', base);
  url.searchParams.set(GAME_PARAM, gameId);
  url.searchParams.set(JOIN_PARAM, code);
  return url.toString();
}

// `{ gameId, code }` when the query names a registered game and a well-formed
// code, else null. A link to a game this build does not have (an old link, a
// typo) opens the plain hub rather than a broken screen.
export function readInvite(search, gameIds) {
  const params = new URLSearchParams(search);
  const gameId = params.get(GAME_PARAM);
  const code = (params.get(JOIN_PARAM) ?? '').trim().toUpperCase();
  if (!gameId || !gameIds.includes(gameId) || !CODE_RE.test(code)) return null;
  return { gameId, code };
}

export function buildCrewInviteUrl(base, code) {
  const url = new URL('/', base);
  url.searchParams.set(CREW_PARAM, code);
  return url.toString();
}

// The crew code a link carries, or null. Never joins by itself: the board
// shows the code and the player presses Join, because joining posts every
// game this device plays from then on, which a stranger's link must not do.
export function readCrewInvite(search) {
  const code = (new URLSearchParams(search).get(CREW_PARAM) ?? '').trim().toUpperCase();
  return CODE_RE.test(code) ? code : null;
}

export function buildFriendUrl(base, code) {
  const url = new URL('/', base);
  url.searchParams.set(FRIEND_PARAM, code);
  return url.toString();
}

// The friend code a link carries, or null. Adding is still a press, since it
// lets that person see when this device is online.
export function readFriendInvite(search) {
  const code = (new URLSearchParams(search).get(FRIEND_PARAM) ?? '').trim().toUpperCase();
  return CODE_RE.test(code) ? code : null;
}

// The same address with the invite taken off, or null when there was none to
// take. The hub reads an invite once and then removes it from the bar, so a
// refresh mid-game does not join the room all over again — and a player who
// left that room is not marched straight back into it.
export function stripInvite(href) {
  const url = new URL(href);
  const params = [GAME_PARAM, JOIN_PARAM, CREW_PARAM, FRIEND_PARAM];
  if (!params.some((p) => url.searchParams.has(p))) return null;
  for (const p of params) url.searchParams.delete(p);
  return url.toString();
}
