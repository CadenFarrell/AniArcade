import { useEffect, useState } from 'react';
import { Button } from '../../../shared/ui';

// How long the table waits on "Tap when ready" before the host may go ahead.
export const START_WITHOUT_MS = 10_000;

// The host's way past a player who never taps ready (Caden, 2026-12-27). The
// song waits for every phone, and a player who is here but looking away is
// something presence cannot see, so one of them held the table for good. It is
// a button and not a timeout because in Last one standing a song costs a life,
// and the host can see whether somebody is only getting a drink.
//
// Whoever is left behind loses nothing: their tap still works, and joins the
// song where the room is (SyncedClipPlayer). Mount it with a key per song, so
// each one waits its own ten seconds.
export default function StartWithout({ room }) {
  const { game } = room;
  const waiting = room.isHost && room.iAmReady && !room.allReady
    && game?.phase === 'listening' && game.clipStartAt == null;
  const [offered, setOffered] = useState(false);
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => setOffered(true), START_WITHOUT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  if (!waiting || !offered) return null;
  return (
    <div className="mt-4">
      <Button variant="secondary" size="lg" fullWidth onClick={room.setClipStart}>
        Start without them
      </Button>
    </div>
  );
}
