import { useId, useState } from 'react';
import GroupInvites from '../shared/components/GroupInvites';
import { useFriends } from '../shared/hooks/useFriends';
import { createGroup } from '../shared/services/groups';
import { GROUP_MAX, GROUP_NAME_MAX } from '../shared/utils/groups';
import { Banner, Button, Card, Checkbox, Input, Label, Modal } from '../shared/ui';
import GroupBoard from './GroupBoard';

// Groups on the Friends page (shared/utils/groups.js has the design): the
// invites to one, the ones this device is in, and "New group". Tapping one
// opens its board (GroupBoard.jsx).
export default function GroupsCard({ myName }) {
  const { friends, seen, groups } = useFriends();
  const [making, setMaking] = useState(false);
  const [open, setOpen] = useState(null);
  // Only people who said yes: the rules refuse the rest.
  const accepted = friends.filter((f) => seen[f.uid]?.waiting === false);
  const group = groups.find((g) => g.id === open);

  return (
    <>
      <GroupInvites myName={myName} />
      <Card title="Your groups">
        {groups.length > 0 ? (
          <ul>
            {groups.map((g) => (
              <li key={g.id} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display font-bold leading-tight text-fg-strong">{g.name}</span>
                  <span className="block truncate text-sm text-fg-helper">{g.members.map((m) => m.name).join(', ')}</span>
                </span>
                <Button variant="secondary" size="sm" aria-label={`Open ${g.name}`} onClick={() => setOpen(g.id)}>
                  Scores
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-body">
            A group keeps score of the online games you all play together, for as long as you keep playing.
          </p>
        )}
        <Button
          variant="secondary"
          size="sm"
          className="mt-3"
          onClick={() => setMaking(true)}
          disabled={!accepted.length || !myName}
        >
          New group
        </Button>
        {!accepted.length && <p className="mt-3 text-sm text-fg-helper">Add a friend first. Once they accept, you can start a group.</p>}
      </Card>
      {making && <NewGroup friends={accepted} myName={myName} onClose={() => setMaking(false)} />}
      {group && <GroupBoard key={group.id} group={group} friends={accepted} myName={myName} onClose={() => setOpen(null)} />}
    </>
  );
}

function NewGroup({ friends, myName, onClose }) {
  const [name, setName] = useState('');
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const headingId = useId();
  const nameId = useId();
  const full = picked.length >= GROUP_MAX - 1;

  const make = async (e) => {
    e.preventDefault();
    if (busy || !name.trim() || !picked.length) return;
    setBusy(true);
    setError('');
    try {
      await createGroup(name, friends.filter((f) => picked.includes(f.uid)), myName);
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} closeOnBackdrop={false} width="sm" labelledBy={headingId}>
      <h2 id={headingId} className="mb-4 font-display text-2xl font-bold text-fg-strong">New group</h2>
      <form onSubmit={make}>
        <Label htmlFor={nameId}>Group name</Label>
        <Input
          id={nameId}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={GROUP_NAME_MAX}
          autoComplete="off"
        />
        <ul className="mt-4 flex flex-col gap-3">
          {friends.map((f) => (
            <li key={f.uid}>
              <Checkbox
                label={f.name}
                checked={picked.includes(f.uid)}
                disabled={full && !picked.includes(f.uid)}
                onChange={(e) => setPicked((p) => (e.target.checked ? [...p, f.uid] : p.filter((u) => u !== f.uid)))}
              />
            </li>
          ))}
        </ul>
        <p className="mt-4 mb-4 text-sm text-fg-helper">
          They join once they accept. Games you’ve already all played together online count too.
        </p>
        {error && <Banner tone="danger" className="mb-4">{error}</Banner>}
        <div className="flex gap-3">
          <Button type="submit" variant="success" fullWidth disabled={busy || !name.trim() || !picked.length}>
            {busy ? 'Making it…' : 'Make group'}
          </Button>
          <Button type="button" variant="secondary" fullWidth onClick={onClose} disabled={busy}>Cancel</Button>
        </div>
      </form>
    </Modal>
  );
}
