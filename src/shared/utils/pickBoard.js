// The table choosing something FOR one player, online: AniGuess's character and
// AniTag's category. Everyone but the target may put one pick up, everyone may
// approve one, and it locks once everybody still here approves the same one.
//
// It used to be a single shared proposal that each new pick overwrote, approvals
// and all, so two people picking at once wiped each other (Caden's playtest,
// 2026-12-26). Now a device only ever writes ITS OWN two paths, so no pick can
// be lost to somebody else's:
//
//   assignments/{targetId}/
//     picks/{playerId}  { id, stamp, value }
//     votes/{playerId}  the id of the pick they approve
//     forRound, …       the locked value, written once by lockPick
//
// A changed pick gets a new `id`, so the votes for the old one count for nothing
// with no write to anybody else's node. Same for a pick from another round: the
// `stamp` names the match AND the round, because round numbers start again on a
// rematch, and a round alone would bring an old pick back with its votes.
//
// Pure: the hooks own every read and write.

export const roundStamp = (matchId, round) => `${matchId ?? ''}:${round}`;

export const newPick = (value, stamp) => ({ id: crypto.randomUUID(), stamp, value });

/**
 * The live picks, in SEAT order: the same order on every device, and one that
 * does not reshuffle under a thumb as votes land.
 *
 * `voterIds` are the players whose approval counts, everyone still here but the
 * target. A leaver's vote is dropped, but their pick stays up to be chosen.
 */
export function readBoard(node, { stamp, seatIds, voterIds }) {
  const votes = node?.votes ?? {};
  return seatIds.flatMap((by) => {
    const pick = node?.picks?.[by];
    if (!pick?.id || pick.stamp !== stamp || pick.value == null) return [];
    return [{ id: pick.id, by, value: pick.value, approvedBy: voterIds.filter((id) => votes[id] === pick.id) }];
  });
}

/** The pick everybody approves, or null. */
export function agreedPick(board, voterIds) {
  if (!voterIds.length) return null;
  return board.find((p) => p.approvedBy.length === voterIds.length) ?? null;
}

/**
 * The transaction body that locks a pick in: the node with the agreed value at
 * its root under `field`, where the round reads it. Checked again here, on what
 * is stored, because somebody may have moved their vote since the caller looked.
 *
 * Undefined aborts, both when nothing is agreed and when this round is already
 * locked; the caller tells them apart with `isLocked`. An empty node goes back as it is: a transaction's
 * first run may see null for a node this device has not cached, and aborting on
 * that would never ask the server.
 */
export function lockPick(node, { stamp, seatIds, voterIds, field }) {
  if (!node) return node;
  if (isLocked(node, stamp)) return undefined;
  const pick = agreedPick(readBoard(node, { stamp, seatIds, voterIds }), voterIds);
  return pick ? { ...node, [field]: pick.value, forRound: stamp } : undefined;
}

export const isLocked = (node, stamp) => node?.forRound === stamp;
