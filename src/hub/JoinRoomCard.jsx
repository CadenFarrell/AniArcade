import { useId, useState } from 'react';
import { findRoom } from '../shared/services/roomLookup';
import { useOnline } from '../shared/hooks/useOnline';
import { Banner, Button, Card, Input, Label } from '../shared/ui';

// A friend's room code, on the Friends page (FriendsScreen.jsx): it finds the game
// by itself, where a player used to open that game's tile, then "Play online",
// then type the code. It was a wide button on the menu for a day, which pushed
// the games down for something most visits never use (Caden, 2026-12-26).
// Finding is all it does. The game's own online screen joins (RoomSetup), so
// picking a profile and every "you can't join" message stay in one place.
export default function JoinRoomCard({ gameIds, onFound }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const online = useOnline();
  const id = useId();

  const join = async (e) => {
    e.preventDefault();
    if (busy || !code.trim()) return;
    setBusy(true);
    setError('');
    try {
      onFound(await findRoom(code, gameIds));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Card title="Join a room">
      <form onSubmit={join}>
        <Label htmlFor={id}>Room code</Label>
        <div className="flex gap-3">
          <Input
            id={id}
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="ABCDE"
            maxLength={5}
            autoComplete="off"
            autoCapitalize="characters"
            className="flex-1 text-center text-lg font-display font-extrabold"
          />
          <Button type="submit" variant="primary" size="lg" disabled={busy || !online || !code.trim()}>
            {busy ? 'Finding…' : 'Join room'}
          </Button>
        </div>
      </form>
      {error && <Banner tone="danger" className="mt-4">{error}</Banner>}
      <p className="mt-3 text-sm text-fg-helper">
        {online ? 'Type the code on your friend’s screen. It opens the right game.' : 'You’re offline. Connect to join a room.'}
      </p>
    </Card>
  );
}
