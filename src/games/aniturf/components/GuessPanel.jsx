import { useState } from 'react';
import RoundHeader from '../../../shared/components/RoundHeader';
import RoundSplit from '../../../shared/components/RoundSplit';
import SpeechBubble from '../../../shared/components/SpeechBubble';
import { StartBar } from '../../../shared/components/SetupLayout';
import { Button } from '../../../shared/ui';
import { TEAM_NAMES, canClaim, canStop, onExtraGuess, remaining } from '../rules';
import TurfBoard from './TurfBoard';

// The team on turn at the board. A character is picked first and guessed
// second, so a stray tap on a phone is a highlight, not a lost turn.
//
// The board comes straight after the heading, and Guess / End turn ride in a
// bar pinned to the bottom of the viewport (the setup screens' StartBar) with
// the clue beside them. On a phone the team rows and the clue bubble above the
// board pushed it ~680px down and the main button ~1,200px down, so every guess
// was scroll down, tap, scroll down again. Whatever the caller passes as
// `children` (the team strip, the clue log) goes under the board; the screen
// around this needs `pb-36!` to clear the bar, as setup screens do.
//
// `canAct` is false for everyone who may watch but not press — the other team,
// and online anyone who has seen the key. `keyView` is only ever a clue-giver's.
// `waiting` is online's pending guess: the clue-giver's phone has not answered.
export default function GuessPanel({
  game, giverName, canAct, onClaim, onStop, keyView = null, keyTeam = null, waiting = false, children,
}) {
  const team = game.turn;
  const [selected, setSelected] = useState(null);
  const pickable = canAct && !waiting;
  // A character somebody else just guessed (online) stops being a valid pick.
  const live = selected != null && canClaim(game, selected) ? selected : null;
  const left = game.claimsLeft;
  const extra = onExtraGuess(game);
  const number = game.clue?.number;
  const clueLine = game.clue ? `“${game.clue.word}: ${number}”` : '';
  const status = waiting ? `${clueLine}. Checking…`
    : canAct ? `${clueLine}. ${live != null ? `Guess ${game.board[live].name}?` : 'Pick a character, then guess.'}`
      : `${clueLine}. ${TEAM_NAMES[team]} is guessing.`;
  const hint = !canAct ? `${TEAM_NAMES[team]} has ${remaining(game, team)} left to find.`
    : extra ? `You found ${number === 1 ? 'the one' : `all ${number}`} from this clue. You can guess once more or end your turn.`
      : 'Which characters does the clue point to? A wrong guess ends your turn.';
  return (
    <>
      <RoundSplit
        left={(
          <>
            <RoundHeader
              title={`${TEAM_NAMES[team]}'s Turn`}
              tag={extra ? 'Extra guess' : `${left} guess${left === 1 ? '' : 'es'} left`}
              hint={hint}
            />
            <TurfBoard
              game={game}
              onSelect={pickable ? (i) => setSelected((cur) => (cur === i ? null : i)) : null}
              selected={pickable ? live : null}
              keyView={keyView}
              keyTeam={keyTeam}
            />
          </>
        )}
      >
        {game.clue && (
          <SpeechBubble who={giverName} verb="says">
            {game.clue.word}: {number}
          </SpeechBubble>
        )}
        {children}
      </RoundSplit>
      <StartBar status={status} ready={canAct && live != null} width="split">
        {canAct && (
          <>
            <Button variant="secondary" size="lg" disabled={waiting || !canStop(game, team)} onClick={onStop}>
              End turn
            </Button>
            <Button
              variant="primary"
              size="lg"
              sound={null}
              disabled={live == null || waiting}
              onClick={() => { const cell = live; setSelected(null); onClaim(cell); }}
            >
              {waiting ? 'Checking…' : live != null ? `Guess ${game.board[live].name}` : 'Guess'}
            </Button>
          </>
        )}
      </StartBar>
    </>
  );
}
