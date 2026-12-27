import HostNext from '../../../shared/components/HostNext';
import { TEAM_STYLE } from '../../../shared/components/teams/teamStyle';
import { teamOf } from '../../../shared/utils/teams';
import { Button, Card, TimerBar } from '../../../shared/ui';
import { kindLine, revealTitle, soundRule } from '../copy';
import CardFace from './CardFace';
import ChoosePanel from './ChoosePanel';
import { GuessBar, GuessFeed } from './Guesses';
import ReadyPanel from './ReadyPanel';
import TurnFrame from './TurnFrame';
import TurnReveal from './TurnReveal';

// One turn on one phone, for a table that can see each other (one room, or a
// video call: the lobby says so). Who you are only changes what the screen
// lets you do: the actor picks, starts and acts; their team types; the other
// team watches the guesses come in.
export default function OnlineRound({ room }) {
  const { game, amActor, card } = room;
  const players = room.seatedPlayers;
  const me = room.myPlayerId;
  const actorName = players.find((p) => p.id === game.actor)?.name ?? 'Someone';
  const team = TEAM_STYLE[game.team].name;
  const myTeamActs = teamOf(game, me) === game.team;
  const frame = (props, body) => (
    <TurnFrame game={game} players={players} youId={me} departedIds={room.departedIds} {...props}>{body}</TurnFrame>
  );

  if (game.phase === 'choosing') {
    if (amActor && card) {
      return frame({ compact: true, title: 'Ready to Act', hint: soundRule(game.sounds) }, (
        <ReadyPanel card={card} note="Make sure your team can see you. The clock starts when you press Start." onStart={room.start} />
      ));
    }
    if (amActor) {
      return frame({ compact: true, title: 'Pick What to Act', hint: 'Pick one card. Nobody else can see these.' }, (
        <ChoosePanel choices={room.choices} onChoose={room.choose} />
      ));
    }
    return frame({ title: `${actorName} Is Choosing`, hint: myTeamActs ? 'Your team guesses this one. Get ready.' : `The ${team} team guesses this one.` }, (
      <Card padding="lg" className="text-center"><p className="text-fg-body">{actorName} is picking something to act out…</p></Card>
    ));
  }

  if (game.phase === 'acting') {
    const clock = <TimerBar secondsLeft={room.clock.secondsLeft} fraction={room.clock.fraction} label="Acting time" />;
    const feed = <GuessFeed game={game} players={players} youId={me} />;
    if (amActor) {
      return frame({ title: 'Act It Out!', hint: soundRule(game.sounds), clock }, (
        <>
          {card && (
            <div className="mb-4 overflow-hidden rounded-pop border border-ink bg-surface">
              <CardFace key={card.key} card={card} />
            </div>
          )}
          <div className="mb-4 flex gap-3">
            <Button variant="primary" className="flex-1" onClick={room.got}>They said it</Button>
            <Button variant="secondary" onClick={room.giveUp}>Skip turn</Button>
          </div>
          {feed}
        </>
      ));
    }
    if (myTeamActs) {
      const waiting = game.guesses.some((g) => g.by === me && g.verdict === 'pending');
      return frame({ title: 'Name It!', hint: `Watch ${actorName}. ${kindLine(game.kind)} Guess as often as you like.`, clock }, (
        <>
          <GuessBar onGuess={room.guess} waiting={waiting} />
          {feed}
        </>
      ));
    }
    return frame({ title: `${actorName} Is Acting`, hint: `${kindLine(game.kind)} Only the ${team} team can guess.`, clock }, feed);
  }

  // Revealed.
  const last = game.turn + 1 >= game.turns;
  return frame({
    compact: true,
    title: game.got && myTeamActs ? 'Your Team Got It!' : revealTitle(game),
    impact: game.got && myTeamActs ? 'correct' : null,
    impactKey: `${room.gameNo}:${game.turn}`,
  }, (
    <TurnReveal game={game} players={players} youId={me}>
      <HostNext readyKey={game.turn} variant="primary" size="lg" fullWidth onClick={room.next}>
        {last ? 'See results' : 'Next turn'}
      </HostNext>
    </TurnReveal>
  ));
}
