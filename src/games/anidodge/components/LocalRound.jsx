import { useDodgeRound } from '../hooks/useDodgeRound';
import DodgeRound from './DodgeRound';
import DodgeResults from './DodgeResults';

// One device, passed round the table. Each player types their answer in
// private (DodgeRound's handoff); the reveal, the table's rulings and the
// prompt are all public, so the device just sits in the middle for those.
export default function LocalRound({ players, opening, pack, settings, resumed = null, onProgress = null, onPlayAgain, onBack }) {
  const round = useDodgeRound(players, opening, pack, settings, { resumed, onProgress });
  const { game } = round;

  if (game.phase === 'finished') {
    return <DodgeResults players={players} game={game} onPlayAgain={onPlayAgain} onBack={onBack} />;
  }
  return (
    <DodgeRound
      game={game}
      players={players}
      index={round.index}
      onLock={round.lock}
      onTimeOut={round.timeOut}
      onPick={round.pick}
      onWrite={round.write}
      onRule={round.rule}
      onChallenge={round.challenge}
      onTakeIt={round.takeIt}
      onSettle={round.settle}
      onNext={round.next}
    />
  );
}
