import RoundHeader from '../../../shared/components/RoundHeader';
import RoundSplit from '../../../shared/components/RoundSplit';
import { TEAM_NAMES, clueLimit, other, remaining, rivalsLeft } from '../rules';
import ClueForm from './ClueForm';
import TurfBoard from './TurfBoard';

// The clue-giver's turn: the key over the board, and the clue. Pressing "Give
// the clue" is also what takes the key off the screen — locally the device goes
// straight to the guessers' board, so there is no separate "hide" for a
// clue-giver to forget.
export default function ClueTurn({ game, team, keyView, onClue }) {
  return (
    <>
      <RoundSplit
        wide="right"
        left={(
          <RoundHeader
            title="Your clue"
            tag={`${TEAM_NAMES[team]}: ${remaining(game, team)} left`}
            hint={`Give a clue for the characters marked ${TEAM_NAMES[team]}. Steer your team away from ${TEAM_NAMES[other(team)]}’s.${rivalsLeft(game) ? ' A rival counts for you if your team finds it first.' : ''}`}
          />
        )}
      >
        <TurfBoard game={game} keyView={keyView} keyTeam={team} />
      </RoundSplit>
      <ClueForm board={game.board} onSubmit={onClue} max={clueLimit(game, team)} />
    </>
  );
}
