import { useEffect, useState } from 'react';
import { addFriend, readRoomUids } from '../services/friends';
import { useFriends } from '../hooks/useFriends';
import { Banner, Button, Card } from '../ui';
import FriendRequest from './FriendRequest';

// Becoming friends with the people you are playing with, one tap each (settled
// with Caden 2026-12-26): in every lobby and under final results, beside the
// crew's invite and never mid-round. Nobody is added by playing together alone,
// because a friend sees when you are online.
//
// A friend is a DEVICE, so each player's uid is looked up from the room's
// `claims`, which any player may read. Draws nothing once everyone is a friend.
export default function AddFriends({ room }) {
  // Only in a real room (useRoomCore's handoff): a screen mounted alone in a
  // test has no database behind it.
  return room.handoff?.uid && room.roomCode ? <Table room={room} /> : null;
}

function Table({ room }) {
  const { phase, friends, requests, seen } = useFriends({ hold: true });
  const roster = room.players ?? room.gameSession?.players ?? [];
  const here = roster.filter((p) => ['active', 'dropping'].includes(room.playerStatuses?.[p.id] ?? 'active'));
  const myName = roster.find((p) => p.id === room.myPlayerId)?.name ?? '';
  const others = here.filter((p) => p.id !== room.myPlayerId);
  const [uids, setUids] = useState({});
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');

  // A seat is claimed before its player appears in the roster, so every
  // newcomer is in the read their arrival causes.
  const ids = others.map((p) => p.id).join('|');
  useEffect(() => {
    if (!ids) return undefined;
    let current = true;
    readRoomUids(room.roomCode).then((read) => { if (current) setUids(read); }).catch(() => {});
    return () => { current = false; };
  }, [room.roomCode, ids]);

  if (phase !== 'ready') return null;
  const table = others.flatMap((p) => {
    const uid = uids[p.id];
    if (typeof uid !== 'string' || uid === room.handoff.uid) return [];
    const asked = friends.some((f) => f.uid === uid);
    return [{ uid, name: p.name, asked, done: asked && !seen[uid]?.waiting }];
  });
  const asking = requests.filter((r) => table.some((t) => t.uid === r.uid));
  const rows = table.filter((t) => !t.done && !asking.some((r) => r.uid === t.uid));

  const add = async (person) => {
    setBusy(person.uid);
    setError('');
    try {
      await addFriend(person, myName);
    } catch (e) {
      setError(e.message);
    }
    setBusy(null);
  };

  return (
    <>
      {asking.map((r) => <FriendRequest key={r.uid} person={r} myName={myName} className="mb-6" />)}
      {rows.length > 0 && (
        <Card title="Add friends" padding="sm" className="mb-6">
          <p className="text-sm text-fg-helper">Friends see when you’re online and can join your room.</p>
          <ul>
            {rows.map((p) => (
              <li key={p.uid} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
                <span className="min-w-0 flex-1 truncate font-display font-bold text-fg-strong">{p.name}</span>
                {p.asked ? (
                  <span role="status" className="text-sm text-fg-helper">Asked</span>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Add ${p.name} as a friend`}
                    onClick={() => add(p)}
                    disabled={busy != null}
                  >
                    {busy === p.uid ? 'Asking…' : 'Add friend'}
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {error && <Banner tone="danger" className="mt-3">{error}</Banner>}
        </Card>
      )}
    </>
  );
}
