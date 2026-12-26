import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import { useFriends, useTable } from '../hooks/useFriends';
import { createGroup, declineTable, declinedTables } from '../services/groups';
import { lastSaved, readLatest, subscribeSaved } from '../services/results';
import { GROUP_NAME_MAX, SAVE_LOOK_BACK, defaultGroupName, isGroupOf, tableKey, worthSaving } from '../utils/groups';
import { Banner, Button, Card, Input, Label } from '../ui';

// "Save this group?" on final results (settled with Caden 2026-12-26): once the
// same three or more people have finished three online games together. One press
// asks the whole table, friends or not, and each still has to accept.
//
// The presser claims it in the room first (useRoomCore's claimGroup), so four
// people pressing at once make one group. Everybody else's copy goes, and does
// not come back for these people: the group's own invite is their question now.
export default function SaveGroup({ room }) {
  // Only in a real room, AddFriends.jsx's test and reason.
  return room.handoff?.uid && room.roomCode ? <Offer room={room} /> : null;
}

function Offer({ room }) {
  const { phase, uid, friends, groups } = useFriends({ hold: true });
  const { others, uids, myName } = useTable(room);
  // The game lands a moment after the results screen does.
  const saved = useSyncExternalStore(subscribeSaved, lastSaved);
  const [worth, setWorth] = useState(null); // the table that has earned it
  const [declined, setDeclined] = useState(declinedTables);
  const [typed, setTyped] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nameId = useId();

  const game = saved?.room === room.roomCode ? saved : null;
  const table = game ? Object.keys(game.players) : [];
  const key = tableKey(table);
  const { groupOffer = null, claimGroup } = room.handoff;
  const theirs = groupOffer != null && groupOffer.by !== room.myPlayerId;
  const open = phase === 'ready' && table.length > 2 && !theirs && !declined.includes(key)
    && !groups.some((g) => isGroupOf(g, table));

  useEffect(() => {
    if (!open || worth === key) return undefined;
    let live = true;
    readLatest(SAVE_LOOK_BACK)
      .then((results) => { if (live && worthSaving(results, key.split('|'))) setWorth(key); })
      .catch(() => { /* offered after the next game instead */ });
    return () => { live = false; };
  }, [open, worth, key, game?.id]);
  useEffect(() => {
    if (theirs && table.length > 2) declineTable(key);
  }, [theirs, table.length, key]);

  if (!open || worth !== key) return null;
  const nameOf = (id) => others.find((p) => uids[p.id] === id)?.name ?? friends.find((f) => f.uid === id)?.name ?? 'Someone';
  const people = table.filter((id) => id !== uid).map((id) => ({ uid: id, name: nameOf(id), game: game.id }));
  const name = typed ?? defaultGroupName([myName, ...people.map((p) => p.name)]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (await claimGroup(game.id)) {
        try {
          await createGroup(name, people, myName);
        } catch (err) {
          await claimGroup(game.id, false).catch(() => {});
          throw err;
        }
      }
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };
  const notNow = () => {
    declineTable(key);
    setDeclined(declinedTables());
  };

  return (
    <Card title="Save this group?" padding="sm" className="mb-6">
      <p className="mb-3 text-fg-body">
        You keep playing together. A group adds up your scores, including the games you’ve already finished.
        Everyone here is asked to join.
      </p>
      <form onSubmit={save}>
        <Label htmlFor={nameId}>Group name</Label>
        <Input id={nameId} type="text" value={name} onChange={(e) => setTyped(e.target.value)} maxLength={GROUP_NAME_MAX} autoComplete="off" />
        <div className="mt-3 flex gap-3">
          <Button type="submit" variant="success" fullWidth disabled={busy || !name.trim()}>{busy ? 'Saving…' : 'Save group'}</Button>
          <Button type="button" variant="secondary" fullWidth onClick={notNow} disabled={busy}>Not now</Button>
        </div>
      </form>
      {error && <Banner tone="danger" className="mt-3">{error}</Banner>}
    </Card>
  );
}
