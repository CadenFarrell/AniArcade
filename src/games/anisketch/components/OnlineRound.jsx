import HostNext from '../../../shared/components/HostNext';
import { Button, Card, TimerBar } from '../../../shared/ui';
import ChoosePanel from './ChoosePanel';
import DrawingBoard from './DrawingBoard';
import PadLayout from './PadLayout';
import { GuessBar, GuessFeed } from './Guesses';
import SketchCanvas from './SketchCanvas';
import TurnFrame from './TurnFrame';
import TurnReveal from './TurnReveal';

// One turn on one phone. Who you are only changes what the screen lets you
// do: the drawer picks, then draws with the toolbar (the character's name in
// their own header — nobody else sees this phone); everyone else watches the
// drawing grow and types guesses. The feed is the same for all.
export default function OnlineRound({ room }) {
  const { game, amDrawer, sketch } = room;
  const players = room.seatedPlayers;
  const me = room.myPlayerId;
  const nameOf = (id) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const drawerName = nameOf(game.drawer);
  const frameProps = { game, players, youId: me, departedIds: room.departedIds };

  if (game.phase === 'choosing') {
    if (amDrawer) {
      return (
        <TurnFrame {...frameProps} title="Pick What to Draw" hint="Pick one from your list. The clock starts when you pick.">
          <ChoosePanel choices={room.choices} onChoose={room.choose} />
        </TurnFrame>
      );
    }
    return (
      <TurnFrame {...frameProps} title={`${drawerName} Is Choosing`} hint="Get ready to guess.">
        <Card padding="lg" className="text-center"><p className="text-fg-body">{drawerName} is picking a character to draw…</p></Card>
      </TurnFrame>
    );
  }

  const clock = <TimerBar secondsLeft={room.clock.secondsLeft} fraction={room.clock.fraction} label="Drawing time" />;

  if (game.phase === 'drawing') {
    if (amDrawer) {
      return (
        <TurnFrame
          {...frameProps}
          width="lg"
          title="Draw!"
          hint={room.character ? `Draw ${room.character.name}. No letters, no words.` : 'No letters, no words.'}
          clock={clock}
        >
          <DrawingBoard key={game.turn} sketch={sketch}>
            {/* Under the toolbar, not under the feed: the feed grows all turn
                and pushed Give up off a phone's screen (SketchCanvas). */}
            <div className="mb-3 flex justify-end">
              <Button variant="secondary" size="sm" onClick={room.giveUp}>Give up</Button>
            </div>
            <GuessFeed game={game} players={players} youId={me} />
          </DrawingBoard>
        </TurnFrame>
      );
    }
    const mine = game.got?.[me];
    const waiting = game.guesses.some((g) => g.by === me && g.verdict === 'pending');
    return (
      <TurnFrame
        {...frameProps}
        width="lg"
        title="Guess the Drawing"
        hint={`${drawerName} is drawing someone from their list. Type who it is.`}
        clock={clock}
        impact={mine ? 'correct' : null}
        impactKey={`${game.turn}`}
      >
        <PadLayout pad={<SketchCanvas strokes={sketch.strokes} label={`${drawerName}’s drawing`} fit className="mb-3" />}>
          {mine
            ? <p className="mb-4 text-center font-display text-lg font-bold text-fg-strong">You got it: +{mine.points}</p>
            : <GuessBar onGuess={room.guess} waiting={waiting} />}
          <GuessFeed game={game} players={players} youId={me} />
        </PadLayout>
      </TurnFrame>
    );
  }

  // Revealed.
  const last = game.turn + 1 >= game.turns;
  return (
    <TurnFrame {...frameProps} width="split" title={game.void ? 'Turn Void' : 'It Was…'}>
      <TurnReveal game={game} players={players} strokes={sketch.strokes} youId={me}>
        <HostNext readyKey={game.turn} variant="primary" size="lg" fullWidth onClick={room.next}>
          {last ? 'See results' : 'Next turn'}
        </HostNext>
      </TurnReveal>
    </TurnFrame>
  );
}
