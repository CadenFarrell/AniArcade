import { useState } from 'react';
import { findRoom } from '../shared/services/roomLookup';
import { Banner, Button, Input, Modal } from '../shared/ui';

// A friend's room code, from the menu: it finds the game by itself, where a
// player used to open that game's tile, then "Play online", then type the code.
// Finding is all it does. The game's own online screen joins (RoomSetup), so
// picking a profile and every "you can't join" message stay in one place.
export default function JoinRoomModal({ gameIds, onFound, onClose }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
    <Modal onClose={onClose} width="sm">
      <h2 className="mb-2 font-display text-3xl font-bold text-fg-strong">Join a room</h2>
      <p className="mb-5 text-fg-body">Type the code on your friend’s screen. It opens the right game for you.</p>
      {error && <Banner tone="danger" className="mb-4">{error}</Banner>}
      <form onSubmit={join}>
        <Input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Room code"
          aria-label="Room code"
          maxLength={5}
          autoComplete="off"
          autoCapitalize="characters"
          className="mb-4 text-center text-lg font-display font-extrabold"
        />
        <Button type="submit" variant="primary" size="lg" fullWidth disabled={busy || !code.trim()} className="mb-3">
          {busy ? 'Finding the room…' : 'Join'}
        </Button>
      </form>
      <Button variant="secondary" fullWidth onClick={onClose}>Cancel</Button>
    </Modal>
  );
}
