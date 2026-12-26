import { useState } from 'react';
import { acceptFriend, removeFriend } from '../services/friends';
import { Banner, Button, Card } from '../ui';

/** Somebody asked to be friends: Accept or Not now, on the Friends page and at the table (AddFriends.jsx). */
export default function FriendRequest({ person, myName, className = '' }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = (action) => async () => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };
  return (
    <Card title={`${person.name} wants to be friends`} padding="sm" className={className}>
      <p className="mb-3 text-fg-body">
        You’ll each see when the other is online, and can join each other’s rooms.
      </p>
      <div className="flex gap-3">
        <Button
          variant="success"
          fullWidth
          aria-label={`Accept ${person.name} as a friend`}
          onClick={run(() => acceptFriend(person, myName))}
          disabled={busy || !myName}
        >
          Accept
        </Button>
        <Button
          variant="secondary"
          fullWidth
          aria-label={`Not now, ${person.name}`}
          onClick={run(() => removeFriend(person.uid))}
          disabled={busy}
        >
          Not now
        </Button>
      </div>
      {!myName && <p className="mt-3 text-sm text-fg-helper">Set your profile on the menu first, so they know who you are.</p>}
      {error && <Banner tone="danger" className="mt-3">{error}</Banner>}
    </Card>
  );
}
