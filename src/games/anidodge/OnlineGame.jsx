import { useMemo } from 'react';
import { useDodgeRoom } from './hooks/useDodgeRoom';
import { useFactPack } from '../../shared/hooks/useFactPack';
import RoomSetup from '../../shared/components/RoomSetup';
import RoomShell from '../../shared/components/RoomShell';
import WaitingScreen from '../../shared/components/WaitingScreen';
import { useSoundCue } from '../../shared/hooks/useSoundCue';
import { countCharacters } from '../../shared/utils/profileStats';
import { HubButton } from '../../shared/ui';
import OnlineLobby from './components/OnlineLobby';
import DodgeRound from './components/DodgeRound';
import DodgeResults from './components/DodgeResults';
import { answererIds, seatIds as seatsOf } from './rules';
import descriptor from './index';

// The online view-router, the same shell as every other game's: RoomShell for
// the way out, the code and the connection banners, and room.view choosing
// the screen. Every phone draws the same DodgeRound; each answers for itself.
export default function OnlineGame({ onBack, onExit }) {
  const pack = useFactPack();
  const room = useDodgeRoom(pack.pack);
  // Seated players only: someone who joined the room but not this game has no
  // seat in it.
  const game = room.game;
  const seatIds = useMemo(() => (game ? seatsOf(game) : []), [game]);
  const table = useMemo(() => room.players.filter((p) => seatIds.includes(p.id)), [room.players, seatIds]);

  // A new prompt to answer, once a round; the judge's turn to pick or write.
  const me = room.myPlayerId;
  const inRound = room.view === 'round' && game;
  const myAnswer = inRound && game.phase === 'answer' && answererIds(game).includes(me) && !game.submitted[me];
  const myPrompt = inRound && game.phase === 'prompt' && game.judgeId === me && game.mode !== 'ladder';
  useSoundCue('turn', myAnswer || myPrompt ? `${game.id}:${game.round}:${game.phase}` : null);
  useSoundCue('reveal', inRound && game.phase === 'review' ? `${game.id}:${game.round}` : null);

  if (!room.roomCode) {
    return (
      <>
        <HubButton onClick={onExit} />
        <RoomSetup game={descriptor} room={room} onBack={onBack} tone="mauve" stat={(p) => `${countCharacters(p)} characters`} />
      </>
    );
  }

  const shell = (children, opts) => <RoomShell room={room} onExit={onExit} matchCall={Boolean(game)} seats={seatIds} {...opts}>{children}</RoomShell>;

  if (!room.view) return shell(<WaitingScreen title="Loading room…" />);
  if (room.view === 'lobby') return shell(<OnlineLobby room={room} pack={pack} />, { codeInPage: true });
  if (!game) return shell(<WaitingScreen title="Loading…" />);

  if (room.view === 'results' || game.phase === 'finished') {
    return shell(
      <DodgeResults
        players={table}
        game={game}
        departedIds={room.departedIds}
        onPlayAgain={room.isHost ? room.returnToLobby : null}
        againLabel="Back to lobby"
      />,
      // The final results: the host may take the table on to another game.
      { nextGame: true },
    );
  }

  return shell(
    <DodgeRound
      game={game}
      players={table}
      index={room.index}
      youId={me}
      clock={room.clock}
      departedIds={room.departedIds}
      activeIds={room.activeIds}
      onLock={room.lock}
      onTimeOut={room.timeOut}
      onPick={room.pick}
      onWrite={room.write}
      onRule={room.rule}
      onChallenge={room.challenge}
      onTakeIt={room.takeIt}
      onNext={room.next}
    />,
  );
}
