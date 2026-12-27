import GuessInput from './GuessInput';
import { Badge, Button, GhostButton, Icon } from '../ui';
import Lives from './Lives';
import { TUNE_WORDS } from './words';

// Everyone-guesses mode, one player per device. No device to pass round — each
// player types their own answer at the same time, and the room hook holds the
// reveal until everyone is in. Since a player only ever sees their own screen the
// input isn't masked (unlike the local pass-and-play version), and other players'
// answers stay hidden here until the reveal so nobody copies.
export default function OnlineSimultaneousRound({
  players, questions, question, game, myPlayerId,
  iHaveAnswered, iAmOut = false, lives = null, eliminated = [], clipStarted,
  onSubmit, onReveal,
  words = TUNE_WORDS, seasonMode = 'off',
}) {
  const answers = game.answers || {};
  // Only players still in the running count toward the gate or the "waiting on"
  // line: an eliminated player will never lock in, so naming them would read as
  // the room waiting on someone who has nothing left to do.
  const contenders = players.filter((p) => !eliminated.includes(p.id));
  const submittedCount = contenders.filter((p) => answers[p.id]).length;
  const waitingOn = contenders.filter((p) => !answers[p.id]);

  // Who's locked in — names only, never their guess or whether it was right.
  const strip = (
    <div className="mt-6 flex flex-wrap justify-center gap-2">
      {players.map((p) => {
        const out = eliminated.includes(p.id);
        const locked = Boolean(answers[p.id]);
        return (
          <Badge
            key={p.id}
            tone={out ? 'red' : locked ? 'lime' : 'neutral'}
            className={out ? 'opacity-60' : ''}
          >
            <Icon
              name={out ? 'skull' : locked ? 'lock' : 'pencil'}
              label={out ? 'Out' : locked ? 'Locked in' : 'Answering'}
            />{' '}
            {p.name}
            {p.id === myPlayerId ? ' (you)' : ''}
            {lives && !out && (
              <Lives count={lives[p.id]} className="ml-1" />
            )}
          </Badge>
        );
      })}
    </div>
  );

  // The host's escape hatch (onReveal is null for everyone else), for a player
  // who has wandered off without leaving. On every screen the host can be on —
  // locked in or knocked out included — since the host who has answered is
  // exactly the one left waiting on the straggler.
  const revealNow = onReveal ? (
    <div className="mt-4 text-center">
      <GhostButton onClick={onReveal}>Reveal now</GhostButton>
    </div>
  ) : null;

  // Knocked out, but still in the room. Spectating is a real state rather than a
  // dead screen: they keep watching the clips and the reveals, and the room does
  // not wait on them.
  if (iAmOut) {
    return (
      <div className="mt-6 text-center">
        <div className="mb-3 text-5xl text-pop-red"><Icon name="skull" /></div>
        <p className="font-display text-xl font-extrabold text-fg-strong">You&apos;re out</p>
        <p className="mt-1 text-fg-helper">
          Keep watching. {waitingOn.length
            ? `${waitingOn.map((p) => p.name).join(', ')} still to answer.`
            : 'Revealing…'}
        </p>
        {strip}
        {revealNow}
      </div>
    );
  }

  if (iHaveAnswered) {
    return (
      <div className="mt-6 text-center">
        <div className="mb-3 text-5xl text-fg-strong"><Icon name="lock" /></div>
        <p className="font-display text-xl font-extrabold text-fg-strong">Locked in</p>
        <p className="mt-1 text-fg-helper">
          {waitingOn.length
            ? `Waiting on ${waitingOn.map((p) => p.name).join(', ')}…`
            : 'Revealing…'}
        </p>
        {strip}
        {revealNow}
      </div>
    );
  }

  if (!clipStarted) {
    return (
      <div className="mt-6 text-center">
        <p className="text-base text-fg-body">{words.waitOnline}</p>
        {strip}
      </div>
    );
  }

  return (
    <div className="mt-6">
      <p className="mb-1 text-center font-display text-xl font-extrabold text-fg-strong">
        Which anime is this?
      </p>
      <p className="mb-4 text-center text-sm text-fg-subtle">
        Everyone types at once. {submittedCount}/{contenders.length} locked in.
      </p>
      <GuessInput
        key={question.id}
        questions={questions}
        placeholder="Type your answer…"
        submitLabel="Lock in"
        skipLabel="Pass"
        seasonMode={seasonMode}
        onSubmit={onSubmit}
        onSkip={() => onSubmit('')}
      />
      {strip}
      {revealNow}
    </div>
  );
}
