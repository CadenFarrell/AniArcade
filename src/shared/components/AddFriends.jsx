import { useState } from 'react';
import { addFriend } from '../services/friends';
import { useFriends, useTable } from '../hooks/useFriends';
import { Banner, Button, Card } from '../ui';
import FriendRequest from './FriendRequest';
import GroupInvites from './GroupInvites';

// Becoming friends with the people you are playing with, one tap each (settled
// with Caden 2026-12-26): in every lobby and under final results, never
// mid-round. Nobody is added by playing together alone,
// because a friend sees when you are online.
//
// A friend is a DEVICE, so each player's uid is looked up from the room's
// `claims`, which any player may read. Draws nothing once everyone is a friend.
// An invite to a group shows here too, since these are the same moments.
export default function AddFriends({ room }) {
  // Only in a real room (useRoomCore's handoff): a screen mounted alone in a
  // test has no database behind it.
  return room.handoff?.uid && room.roomCode ? <Table room={room} /> : null;
}

function Table({ room }) {
  const { phase, friends, requests, seen } = useFriends({ hold: true });
  const { others, uids, myName } = useTable(room);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');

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
      <GroupInvites myName={myName} className="mb-6" />
      {asking.map((r) => <FriendRequest key={r.uid} person={r} myName={myName} className="mb-6" />)}
      {rows.length > 0 && (
        <Card title="Add friends" padding="sm" className="mb-6">
          {/* The longer line is for a device with no friends yet, who has never
              been told what one is for. Being seen online stays in both: it is
              the part somebody might say no to. */}
          <p className="text-sm text-fg-helper">
            {friends.length
              ? 'Friends see when you’re online and can join your room.'
              : 'Once they accept, you can join each other’s rooms without a code. You’ll also see when each other is online.'}
          </p>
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
