import { useState } from 'react';
import { useConfirm } from '../shared/hooks/useConfirm';
import { useFriends } from '../shared/hooks/useFriends';
import { useSoundCue } from '../shared/hooks/useSoundCue';
import { dismissInvite, leaveMyRoom } from '../shared/services/friends';
import { Button } from '../shared/ui';

// A friend's invite to their room (settled with Caden 2026-12-26), drawn by
// HubScreen over whatever is up. Two shapes:
//
// - The card, on the menu, in a lobby and over final results. Not a dialog:
//   nothing under it is blocked, and it takes no focus.
// - A strip, any other time a game is open, local games included. It must never
//   cover a turn or move one, so it sits in the 24px every Screen leaves
//   between the top bar (h-14) and its first line (pt-20), and it is `absolute`,
//   so it scrolls away with the page instead of riding over it. Tapping it
//   opens the card, and tapping it again puts the card away.
//
// Which one is RoomShell's `calm` (services/friends.js). An invite that is over
// leaves by itself: the service only ever hands out live ones.
export default function GameInvite({ games, inGame, onJoin }) {
  const { invites, calm } = useFriends();
  const known = invites.flatMap((i) => {
    const game = games.find((g) => g.id === i.game);
    return game ? [{ ...i, title: game.title }] : []; // a game this build lacks
  });
  const [invite] = known;
  const key = invite ? `${invite.from}:${invite.at}` : null;
  const [openedFor, setOpenedFor] = useState(null);
  const { ask, dialog } = useConfirm(key);
  useSoundCue('open', key);
  if (!invite) return null;

  const midGame = inGame && !calm;
  const text = `${invite.name} invited you to ${invite.title}`;
  const join = () => {
    dismissInvite(invite.from);
    onJoin({ gameId: invite.game, code: invite.room, leave: leaveMyRoom });
  };
  const askJoin = () => ask({
    title: 'Leave this game?',
    message: `You’ll go to ${invite.name}’s ${invite.title} room.`,
    confirmLabel: 'Leave and join',
    cancelLabel: 'Keep playing',
    onConfirm: join,
  });
  const open = !midGame || openedFor === key;

  return (
    <>
      {midGame && (
        <div style={{ top: '3.5rem' }} className="absolute inset-x-0 z-30 flex justify-center px-3">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpenedFor(open ? null : key)}
            className="focus-pop h-6 max-w-full truncate rounded-md bg-pop-purple px-3 text-xs font-bold text-paper"
          >
            {text}
          </button>
        </div>
      )}
      {open && (
        <section
          aria-label="Game invite"
          // Under the strip when there is one. Inline, both here and above: new
          // classes would put the hub's stylesheet over its size budget.
          style={{ top: midGame ? '5.5rem' : '4rem' }}
          className="card-pop fixed left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 p-4 shadow-pop"
        >
          <p role="status" className="mb-3 font-display text-lg font-bold leading-tight text-fg-strong [overflow-wrap:anywhere]">
            {text}
          </p>
          <div className="flex gap-3">
            <Button variant="success" fullWidth onClick={midGame ? askJoin : join}>Join</Button>
            <Button variant="secondary" fullWidth onClick={() => dismissInvite(invite.from)}>Not now</Button>
          </div>
          {known.length > 1 && <p className="mt-2 text-sm text-fg-helper">and {known.length - 1} more</p>}
        </section>
      )}
      {dialog}
    </>
  );
}
