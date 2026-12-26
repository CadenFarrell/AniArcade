import { useState } from 'react';
import { useFriends } from '../hooks/useFriends';
import { cancelGroupInvite, joinGroup } from '../services/groups';
import { Banner, Button, Card } from '../ui';

/** Somebody asked this device into a group: on the Friends page, in a lobby and under final results, never mid-round. */
export default function GroupInvites({ myName, className = '' }) {
  const { groupInvites } = useFriends();
  return groupInvites.map((i) => <Invite key={i.id} invite={i} myName={myName} className={className} />);
}

function Invite({ invite, myName, className }) {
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
    <Card title={`${invite.byName} wants you in ${invite.group}`} padding="sm" className={className}>
      <p className="mb-3 text-fg-body">
        A group keeps score of the online games you all play together. Everyone in it sees your name and your
        scores, but not when you’re online.
      </p>
      <div className="flex gap-3">
        <Button
          variant="success"
          fullWidth
          aria-label={`Join group ${invite.group}`}
          onClick={run(() => joinGroup(invite, myName))}
          disabled={busy || !myName}
        >
          Join group
        </Button>
        <Button
          variant="secondary"
          fullWidth
          aria-label={`Not now, ${invite.group}`}
          onClick={run(() => cancelGroupInvite(invite.id))}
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
