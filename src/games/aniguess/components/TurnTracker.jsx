import PlayerRow from '../../../shared/components/PlayerRow';
import { Icon, PlaceMark } from '../../../shared/ui';

// Whose turn it is, as the arcade's row of faces (PlayerRow): the guesser framed
// under NOW, everyone who has solved it carrying their place, everyone still
// going an hourglass. The place is what a solved player's chip used to say; the
// row is in seat order, so it is also the order the turns go round.
export default function TurnTracker({ players, currentPlayerId, lockedPositions }) {
  const lockFor = (id) => lockedPositions.find((lp) => lp.playerId === id);
  return (
    <PlayerRow
      players={players}
      activeId={currentPlayerId}
      label="Turn order"
      status={(player) => {
        const locked = lockFor(player.id);
        // Gave up, or ran out of turns: locked with no place to show.
        if (locked?.unsolved) return <span className="text-sm text-fg-helper">Out</span>;
        if (locked) {
          const tied = lockedPositions.filter((lp) => !lp.unsolved && lp.turnsUsed === locked.turnsUsed).length > 1;
          return (
            <span className="inline-flex items-center gap-1 text-sm">
              <PlaceMark place={locked.position} />
              {tied && <span className="font-display text-[0.625rem] font-bold text-pop-amber">Tie</span>}
            </span>
          );
        }
        if (player.id === currentPlayerId) return null;
        return <span className="text-sm text-fg-helper"><Icon name="hourglass" label="Waiting" /></span>;
      }}
    />
  );
}
