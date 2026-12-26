import { useEffect, useId, useRef, useState } from 'react';
import { useInvite } from '../context/inviteContext';
import { playSound } from '../services/sound';
import { accentBg } from '../ui/accents';
import { Banner, Button, Card, Icon, Modal } from '../ui';
import { LOBBY_VIEWS } from '../utils/night';
import WaitingScreen from './WaitingScreen';

// Next game, same table (shared/utils/handoff.js): the two screens of it that
// live in the room the table is leaving. Both read `room.handoff`, which every
// game's room hook passes through from useRoomCore.

// How long a follower waits on the host's new room before being offered a way
// back. Creating one is a handful of writes, so this is long past a slow
// phone: past it the host's device has most likely gone.
export const FOLLOW_PATIENCE_MS = 20000;

/**
 * The panel under a room's final results: every other game with its one-line
 * description, for the whole table. A guest used to see only "waiting for the
 * host", and went back to the hub to read what there was to ask for.
 *
 * The host's tap is the pick: it writes it into this room and then leaves for
 * the new game, whose RoomSetup makes the room. Anyone else's tap is a
 * suggestion (`state/wishes`), and their name shows on that game for everyone.
 * One suggestion each, so a tap on another game moves it.
 */
export function NextGamePicker({ room }) {
  if (!useCanMove(room)) return null;
  return (
    <Card title="Next game" className="mb-6">
      <GameChoices room={room} />
    </Card>
  );
}

// Whether this room can take its table anywhere: no hub around the game (a
// component test), or nothing else to play, and there is no list to show.
function useCanMove(room) {
  const invite = useInvite();
  return Boolean(invite?.follow && room.handoff && invite.nextGames?.length);
}

/**
 * The same list from any online lobby, behind one button: picking a game used to
 * be final, since only results screens carried the list. It is the same move
 * (`state/next`), and RoomShell's FollowScreen takes everyone along from
 * whatever view the room is on. Not offered mid-game.
 */
export function ChangeGame({ room }) {
  const invite = useInvite();
  const [open, setOpen] = useState(false);
  const titleId = useId();
  if (!useCanMove(room)) return null;
  const label = room.isHost ? 'Change game' : 'Suggest a game';
  const wishes = room.handoff.wishes ?? {};
  const wants = (room.activePlayers ?? room.players ?? []).flatMap((p) => {
    const game = invite.nextGames.find((g) => g.id === wishes[p.id]);
    if (!game) return [];
    return [p.id === room.myPlayerId ? `You want ${game.title}` : `${p.name} wants ${game.title}`];
  });
  return (
    <div className="mb-6">
      <Button variant="secondary" fullWidth onClick={() => setOpen(true)}>{label}</Button>
      {wants.length > 0 && <p className="mt-2 text-sm text-fg-helper">{wants.join(' · ')}</p>}
      {open && (
        <Modal width="lg" labelledBy={titleId} onClose={() => setOpen(false)}>
          <h2 id={titleId} className="mb-2 font-display text-2xl font-bold text-fg-strong">{label}</h2>
          <GameChoices room={room} />
          <Button variant="neutral" fullWidth className="mt-4" onClick={() => setOpen(false)}>Close</Button>
        </Modal>
      )}
    </div>
  );
}

function GameChoices({ room }) {
  const invite = useInvite();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const choices = invite?.nextGames ?? [];
  const { wishes = {}, wish } = room.handoff;
  const here = room.activePlayers ?? room.players ?? [];
  const wantedBy = (id) => here.filter((p) => wishes[p.id] === id).map((p) => (p.id === room.myPlayerId ? 'You' : p.name));
  const mine = wishes[room.myPlayerId] ?? null;
  const pick = async (game) => {
    setBusy(game.id);
    setError('');
    try {
      await room.handoff.start(game.id);
    } catch (e) {
      setError(e?.message || 'Could not reach the room. Check your connection and try again.');
      setBusy(null);
      return;
    }
    playSound('select');
    invite.follow({ gameId: game.id, from: room.roomCode, leave: room.leaveRoom });
  };

  return (
    <>
      <p className="mb-4 text-sm text-fg-body">
        {room.isHost
          ? 'Pick a game and everyone here moves with you.'
          : `Tap the one you want. ${room.hostName || 'The host'} makes the pick.`}
      </p>
      {error && <Banner tone="danger" className="mb-4">{error}</Banner>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {choices.map((game) => {
          const wanted = wantedBy(game.id);
          const picked = !room.isHost && mine === game.id;
          return (
            <li key={game.id}>
              <button
                type="button"
                onClick={() => (room.isHost ? pick(game) : wish?.(picked ? null : game.id))}
                disabled={busy != null}
                // Named by what a press does, for the playtest bots and a
                // screen reader alike; the description is read after it.
                aria-label={room.isHost ? `Play ${game.title} next` : `Suggest ${game.title}`}
                aria-describedby={`next-${game.id}`}
                aria-pressed={room.isHost ? undefined : picked}
                className={`focus-pop flex h-full w-full items-stretch gap-3 rounded-pop-sm border-2 p-3 text-left
                  transition-colors disabled:opacity-60
                  ${picked ? 'border-ink bg-surface-2' : 'border-line bg-surface hover:border-line-loud'}`}
              >
                <span aria-hidden="true" className={`w-1.5 flex-shrink-0 rounded-full ${accentBg(game.accent)}`} />
                <span id={`next-${game.id}`} className="min-w-0">
                  <span className="block font-display text-lg font-bold leading-tight text-fg-strong">
                    {busy === game.id ? 'Opening…' : game.title}
                  </span>
                  <span className="mt-0.5 block text-sm text-fg-helper">{game.blurb}</span>
                  {wanted.length > 0 && (
                    <span className="mt-1 block text-sm font-bold text-pop-lime">
                      <Icon name="check" /> {wanted.join(', ')}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/**
 * What everyone but the host sees once a pick is in: a wait while the new room
 * is made, then — the moment its code lands — this device leaves the room and
 * the hub opens the new game, which joins by itself (the invite path). It
 * replaces whatever screen the room was on, so a follower cannot start
 * anything in a room the table is leaving.
 */
export function FollowScreen({ room, next }) {
  const invite = useInvite();
  const game = invite?.nextGames?.find((g) => g.id === next.gameId) ?? null;
  const [patient, setPatient] = useState(true);

  // Once per code: the follow swaps this whole game out, but a re-render in
  // between must not leave the room twice.
  const followed = useRef(null);
  useEffect(() => {
    if (!next.code || !invite?.follow || followed.current === next.code) return;
    followed.current = next.code;
    // Refused (and nothing left) for a game this build lacks, which is the
    // "Update needed" screen below.
    invite.follow({ gameId: next.gameId, code: next.code, leave: room.leaveRoom });
  }, [next.code, next.gameId, invite, room.leaveRoom]);

  useEffect(() => {
    if (next.code) return undefined;
    const id = setTimeout(() => setPatient(false), FOLLOW_PATIENCE_MS);
    return () => clearTimeout(id);
  }, [next.code]);

  const inLobby = LOBBY_VIEWS.includes(room.view);
  const who = next.byName || 'The host';
  // A pick this build has never heard of: the host is on a newer one.
  if (invite && !game) {
    return (
      <WaitingScreen
        icon="warning"
        title="Update needed"
        subtitle={`${who} picked a game this page doesn’t have yet. Reload, then join with the code ${next.code ?? 'they share'}.`}
      />
    );
  }

  return (
    <WaitingScreen
      title={`On to ${game?.title ?? 'the next game'}`}
      subtitle={`${who} is opening the room. You'll join it by yourself.`}
    >
      {!patient && !next.code && (
        // Anyone may take the pick back out: a host whose phone died after
        // pressing it would otherwise hold the whole table on this screen.
        <Button variant="secondary" fullWidth onClick={() => room.handoff.cancel(room.roomCode).catch(() => {})}>
          {inLobby ? 'Back to the lobby' : 'Back to the results'}
        </Button>
      )}
    </WaitingScreen>
  );
}
