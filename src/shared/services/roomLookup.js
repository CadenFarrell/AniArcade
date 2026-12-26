// Which game a room code belongs to, for "Join a room" on the Friends
// page (hub/JoinRoomCard.jsx). Codes are app-wide, so the code alone finds the room,
// and the room says its game (`rooms/{code}/game`, written by createRoom).
//
// Firebase is imported when a player asks, never at the top: this file is
// reached from the hub, which carries none of it (reports.js says why).

// useRoomCore's alphabet: no 0/O/1/I.
const CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;

/**
 * Resolves to `{ gameId, code }`, or throws an Error whose message is for the
 * player. `gameIds` is what this build has. Whether the room will take this
 * player (started already, name taken) is joinRoom's to say, a moment later.
 */
export async function findRoom(typed, gameIds) {
  const code = String(typed ?? '').trim().toUpperCase();
  if (!CODE_RE.test(code)) throw new Error('A room code is 5 letters and numbers. Check it and try again.');
  let created;
  let gameId;
  try {
    const [{ get, ref }, { ensureSignedIn, getFirebaseDb }, { whenAuthed }] = await Promise.all([
      import('firebase/database'), import('./firebase'), import('./whenAuthed'),
    ]);
    // Signed in before the database is touched, for whenAuthed's reason.
    await ensureSignedIn();
    const db = getFirebaseDb();
    created = (await whenAuthed(() => get(ref(db, `rooms/${code}/createdAt`)))).exists();
    if (created) gameId = (await get(ref(db, `rooms/${code}/game`))).val();
  } catch {
    throw new Error('Couldn’t look that room up. Check your connection and try again.');
  }
  if (!created) throw new Error(`There’s no room ${code}. Check the code with your friend.`);
  // No label: the host's app is from before rooms had one.
  if (!gameIds.includes(gameId)) {
    throw new Error('Couldn’t tell which game that room is playing. Ask your friend to share the invite link instead.');
  }
  return { gameId, code };
}
