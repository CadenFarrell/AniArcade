import { useEffect, useState } from 'react';
import Handoff from '../../../shared/components/Handoff';
import NextButton from '../../../shared/components/NextButton';
import { TEAM_STYLE } from '../../../shared/components/teams/teamStyle';
import { useSoundCue } from '../../../shared/hooks/useSoundCue';
import { other } from '../../../shared/utils/teams';
import { Button, TimerBar } from '../../../shared/ui';
import { kindLine, revealTitle, soundRule } from '../copy';
import { useActRound } from '../hooks/useActRound';
import AniActResults from './AniActResults';
import ChoosePanel from './ChoosePanel';
import ReadyPanel from './ReadyPanel';
import TurnFrame from './TurnFrame';
import TurnReveal from './TurnReveal';

// One device, two holders. The actor gets it behind a handoff, picks a card in
// private and presses "Start acting"; then it goes to the OTHER team, who keep
// time, may peek at the answer, and tap "They got it". They are the right ones
// to hold it: they know the answer without spoiling it for anyone, and they are
// the last people to be generous about it.
export default function LocalRound({ players, teams, settings, resumed = null, onProgress = null, onPlayAgain, onBack }) {
  const round = useActRound(players, teams, settings, { resumed, onProgress });
  const { game, clock, choices, card } = round;
  // Which TURN's actor has the device in hand, not which player: with a small
  // team the same person can act again.
  const [holding, setHolding] = useState(null);
  const actor = players.find((p) => p.id === game.actor);
  const name = actor?.name ?? 'The actor';

  useSoundCue('reveal', game.phase === 'revealed' ? `${game.turn}` : null);

  if (game.phase === 'finished') {
    return <AniActResults game={game} players={players} onPlayAgain={onPlayAgain} onBack={onBack} />;
  }

  const frame = (props, body) => <TurnFrame game={game} players={players} {...props}>{body}</TurnFrame>;
  const team = TEAM_STYLE[game.team].name;
  const rivals = TEAM_STYLE[other(game.team)].name;

  if (game.phase === 'choosing') {
    if (holding !== game.turn) {
      return frame({ compact: true, title: `${name} Acts`, hint: `${team} team’s turn. Pass the device to ${name}.` }, (
        <Handoff
          player={actor}
          note="Everyone else, look away. Only the actor sees the cards."
          cta={`I'm ${name} — ready`}
          onReady={() => setHolding(game.turn)}
          compact
        />
      ));
    }
    if (!card) {
      return frame({ compact: true, title: 'Pick What to Act', hint: 'Pick one card. Don’t let your team see it.' }, (
        <ChoosePanel choices={choices} onChoose={round.choose} />
      ));
    }
    return frame({ compact: true, title: 'Ready to Act', hint: soundRule(game.sounds) }, (
      <ReadyPanel
        card={card}
        note={`Press Start, then hand the device to the ${rivals} team. They keep time.`}
        onStart={round.start}
      />
    ));
  }

  if (game.phase === 'acting') {
    return frame({
      title: 'Act It Out!',
      hint: `${name} is acting for the ${team} team. ${kindLine(game.kind)} ${soundRule(game.sounds)}`,
      clock: <TimerBar secondsLeft={clock.secondsLeft} fraction={clock.fraction} label="Acting time" />,
    }, (
      <>
        <p className="mb-4 text-center text-fg-body">{rivals} team, hold the device. Tap when they name it.</p>
        <Button variant="primary" size="lg" fullWidth className="mb-4" onClick={round.got}>They got it</Button>
        <div className="flex items-center gap-3">
          <Peek name={card?.name} />
          <Button variant="secondary" size="sm" className="ml-auto" onClick={round.giveUp}>Skip turn</Button>
        </div>
      </>
    ));
  }

  // Revealed. Locally the card goes into the game on the way out (the hook's
  // `next`), so the reveal shows it from the actor's pick.
  const shown = { ...game, reveal: game.reveal ?? card };
  const last = game.turn + 1 >= game.turns;
  return frame({ compact: true, title: revealTitle(game) }, (
    <TurnReveal game={shown} players={players}>
      <NextButton variant="primary" size="lg" fullWidth onClick={round.next}>
        {last ? 'See results' : 'Next turn'}
      </NextButton>
    </TurnReveal>
  ));
}

// The answer for two seconds, for whoever is judging: shown all turn, the
// guessing team would read it over their shoulder.
function Peek({ name }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => setOpen(false), 2000);
    return () => clearTimeout(t);
  }, [open]);
  if (!name) return null;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)} disabled={open}>Peek at the answer</Button>
      <span aria-live="polite" className="min-w-0 font-bold text-fg-strong [overflow-wrap:anywhere]">{open ? name : ''}</span>
    </div>
  );
}
