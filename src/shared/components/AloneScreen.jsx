import { Button, GhostButton } from '../ui';
import { RoomCode } from './Lobby';
import WaitingScreen from './WaitingScreen';

// Everybody else has gone in the middle of a game (useRoomCore's `alone`).
// RoomShell draws this in place of the game, which stays exactly where it was
// underneath, and takes it away again the moment somebody returns.
//
// The two room-moving buttons wait for the crown: in most games only the host
// may press them, and when the host is who left it takes a moment to move here.
// `room.seeScores` is absent in a game that cannot end early.
export default function AloneScreen({ room, players = [], onLeave }) {
  const names = players.filter((p) => p.id !== room.myPlayerId).map((p) => p.name);
  const who = names.length > 1
    ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
    : names[0] ?? 'The other player';

  return (
    <WaitingScreen
      icon="hourglass"
      title="Everyone else left"
      subtitle={`${who} left or lost connection. They can rejoin with the same name and this code.`}
    >
      <div className="mb-6 flex justify-center"><RoomCode code={room.roomCode} /></div>
      {room.seeScores && (
        <Button size="lg" fullWidth disabled={!room.isHost} onClick={() => room.seeScores()}>
          See the scores
        </Button>
      )}
      <Button
        variant="secondary"
        size="lg"
        fullWidth
        className="mt-3"
        disabled={!room.isHost}
        onClick={() => room.returnToLobby()}
      >
        Back to lobby
      </Button>
      <GhostButton className="mt-3" onClick={onLeave}>Leave the room</GhostButton>
    </WaitingScreen>
  );
}
