import { useEffect, useState } from 'react';
import { useCoverGame } from '../context/coverGameContext';
import { useInvite } from '../context/inviteContext';
import { useFriends, useTable } from '../hooks/useFriends';
import { inviteToRoom } from '../services/friends';
import { INVITE_AGAIN_MS, friendRows } from '../utils/friends';
import { Banner, Button, Card } from '../ui';

// Calling friends into this room (settled with Caden 2026-12-26): in every
// lobby, from anyone in it, to the friends who have AniArcade open. What they
// see is hub/GameInvite.jsx. Draws nothing for a player with no friends, or
// with all of them already here.
export default function InviteFriends({ room }) {
  // Only in a real room, AddFriends.jsx's test and reason.
  return room.handoff?.uid && room.roomCode ? <Friends room={room} /> : null;
}

function Friends({ room }) {
  const { phase, friends, seen, invited } = useFriends({ hold: true });
  const { others, uids, myName } = useTable(room);
  const cover = useCoverGame();
  const choices = useInvite()?.nextGames ?? [];
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());

  // Gives each "Invited" its button back.
  useEffect(() => {
    const waits = Object.values(invited).map((at) => at + INVITE_AGAIN_MS - Date.now()).filter((ms) => ms > 0);
    if (!waits.length) return undefined;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(...waits));
    return () => clearTimeout(timer);
  }, [invited, now]);

  if (phase !== 'ready') return null;
  const here = new Set(others.map((p) => uids[p.id]));
  const away = friendRows(friends, seen, cover ? [cover, ...choices] : choices)
    .filter((f) => !f.waiting && !here.has(f.uid));
  if (!away.length) return null;
  const online = away.filter((f) => f.here);

  const invite = async (friend) => {
    setBusy(friend.uid);
    setError('');
    try {
      await inviteToRoom(friend, myName);
    } catch (e) {
      setError(e.message);
    }
    setBusy(null);
  };

  return (
    <Card title="Invite friends" padding="sm" className="mb-6">
      {online.length === 0 && <p className="text-sm text-fg-helper">None of your friends are online right now.</p>}
      <ul>
        {online.map((f) => (
          <li key={f.uid} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display font-bold leading-tight text-fg-strong">{f.name}</span>
              <span className="block truncate text-sm text-fg-helper">{f.line}</span>
            </span>
            {invited[f.uid] + INVITE_AGAIN_MS > now ? (
              <span role="status" className="text-sm text-fg-helper">Invited</span>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                aria-label={`Invite ${f.name}`}
                onClick={() => invite(f)}
                disabled={busy != null}
              >
                {busy === f.uid ? 'Inviting…' : 'Invite'}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {error && <Banner tone="danger" className="mt-3">{error}</Banner>}
    </Card>
  );
}
