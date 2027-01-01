import { useId, useState } from 'react';
import FriendRequest from '../shared/components/FriendRequest';
import Kachi from '../shared/components/Kachi';
import { useConfirm } from '../shared/hooks/useConfirm';
import { useFriends } from '../shared/hooks/useFriends';
import { useOnline } from '../shared/hooks/useOnline';
import { addFriendByCode, getFriendCode, removeFriend, retryFriends } from '../shared/services/friends';
import { FRIEND_CODE_RE, cleanFriendCode, friendRows } from '../shared/utils/friends';
import { buildFriendUrl } from '../shared/utils/inviteLink';
import { Badge, Banner, Button, Card, GhostButton, Icon, Input, Label } from '../shared/ui';
import FriendScore from './FriendScore';

// The top of the Friends page: who has asked, who is on, and how to add someone
// (shared/utils/friends.js has the design). Opening the page connects nothing by
// itself on a device with no friends; asking for a code or adding someone does.

export default function FriendsList({ myName, games, invited = null, onRoom }) {
  const { phase, friends, requests, seen, code } = useFriends();
  const online = useOnline();
  const [error, setError] = useState('');
  const [scoreOf, setScoreOf] = useState(null);
  const { ask, dialog } = useConfirm();
  const rows = friendRows(friends, seen, games);

  const remove = (f) => ask({
    title: `Remove ${f.name}?`,
    message: 'You won’t see each other online any more. They come off your list, and you come off theirs.',
    confirmLabel: `Remove ${f.name}`,
    cancelLabel: 'Keep',
    onConfirm: () => {
      setError('');
      removeFriend(f.uid).catch((e) => setError(e.message));
    },
  });

  return (
    <>
      {requests.map((r) => <FriendRequest key={r.uid} person={r} myName={myName} />)}

      <Card title="Your friends">
        {phase === 'error' && (
          <div className="mb-3">
            <Banner tone="danger" className="mb-3">Couldn’t load your friends. Check your connection.</Banner>
            <Button variant="secondary" size="sm" onClick={retryFriends}>Try again</Button>
          </div>
        )}
        {phase === 'loading' && <p className="text-sm text-fg-body">Loading your friends…</p>}
        {(phase === 'off' || phase === 'ready') && !rows.length && (
          <Kachi look="rest-grin">
            Nobody here yet. Play online together and add them from the lobby, or swap codes below.
          </Kachi>
        )}
        {rows.length > 0 && (
          <ul>
            {rows.map((f) => (
              <li key={f.uid} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
                <span className="min-w-0 flex-1">
                  <button
                    type="button"
                    aria-label={`You and ${f.name}`}
                    onClick={() => setScoreOf(f)}
                    className="focus-pop block max-w-full truncate rounded-md text-left font-display font-bold leading-tight text-fg-strong underline decoration-2 underline-offset-2"
                  >
                    {f.name}
                  </button>
                  <span className={`block truncate text-sm ${f.here ? 'font-bold text-pop-lime' : 'text-fg-helper'}`}>
                    {f.line}
                  </span>
                </span>
                {f.room && (
                  <Button variant="primary" size="sm" aria-label={`Join ${f.name}`} onClick={() => onRoom(f.room)}>
                    Join
                  </Button>
                )}
                <GhostButton className="shrink-0 text-sm" aria-label={`Remove ${f.name}`} onClick={() => remove(f)}>
                  Remove
                </GhostButton>
              </li>
            ))}
          </ul>
        )}
        {rows.length > 0 && <p className="mt-3 text-sm text-fg-helper">Tap a name to see how you two compare.</p>}
        {error && <Banner tone="danger" className="mt-3">{error}</Banner>}
      </Card>

      <AddByCode myName={myName} invited={invited} online={online} />
      <MyCode code={code} online={online} />
      {scoreOf && <FriendScore friend={scoreOf} onClose={() => setScoreOf(null)} />}
      {dialog}
    </>
  );
}

function AddByCode({ myName, invited, online }) {
  const [typed, setTyped] = useState(invited ?? '');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const id = useId();
  const ok = FRIEND_CODE_RE.test(cleanFriendCode(typed));

  const add = async (e) => {
    e.preventDefault();
    if (busy || !ok || !myName) return;
    setBusy(true);
    setNote(null);
    try {
      await addFriendByCode(typed, myName);
      setTyped('');
      setNote({ tone: 'success', text: 'Asked. They show up as online once they accept.' });
    } catch (err) {
      setNote({ tone: 'danger', text: err.message });
    }
    setBusy(false);
  };

  return (
    <Card title="Add a friend">
      <form onSubmit={add}>
        <Label htmlFor={id}>Friend code</Label>
        <div className="flex gap-3">
          <Input
            id={id}
            type="text"
            value={typed}
            onChange={(e) => setTyped(cleanFriendCode(e.target.value))}
            placeholder="ABCDE"
            maxLength={5}
            autoComplete="off"
            autoCapitalize="characters"
            className="flex-1 text-center text-lg font-display font-extrabold"
          />
          <Button type="submit" variant="secondary" size="lg" disabled={busy || !online || !ok || !myName}>
            {busy ? 'Asking…' : 'Add'}
          </Button>
        </div>
      </form>
      {note && <Banner tone={note.tone} className="mt-4">{note.text}</Banner>}
      <p className="mt-3 text-sm text-fg-helper">
        {myName
          ? 'Friends see when you’re online and can join your room.'
          : 'Set your profile on the menu first, so your friend knows who’s asking.'}
      </p>
    </Card>
  );
}

function MyCode({ code, online }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const get = async () => {
    setBusy(true);
    setNote('');
    try {
      await getFriendCode();
    } catch (e) {
      setNote(e.message);
    }
    setBusy(false);
  };
  const share = async () => {
    const url = buildFriendUrl(window.location.href, code);
    if (canShare) {
      try {
        await navigator.share({ title: 'Add me on AniArcade', text: `Friend code ${code}`, url });
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNote('Link copied');
    } catch {
      setNote('Couldn’t copy. Share the code instead.');
    }
  };

  return (
    <Card title="Your friend code" padding="sm">
      <div className="flex items-center gap-3">
        {code ? (
          <>
            <Badge tone="lime" className="text-base">{code}</Badge>
            <Button variant="secondary" size="sm" onClick={share}><Icon name="link" /> Share link</Button>
          </>
        ) : (
          <Button variant="secondary" size="sm" onClick={get} disabled={busy || !online}>
            {busy ? 'Getting it…' : 'Get my code'}
          </Button>
        )}
      </div>
      <p role="status" className="min-h-4 text-xs font-bold">{note}</p>
    </Card>
  );
}
