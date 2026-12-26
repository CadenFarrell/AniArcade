import GuessInput from './GuessInput';
import { Button, GhostButton, Icon } from '../ui';
import { TUNE_WORDS } from './words';

// Race mode, one player per device. The buzz is the whole game — first device to
// claim it (a transaction in the room hook) gets the guess box; everyone else is
// told to wait. A miss locks this player out for the song and the clip picks back
// up for the rest.
export default function OnlineRaceRound({
  players, questions, question, game, myPlayerId,
  isMyBuzz, clipStarted, clipDone,
  onBuzz, onAnswer, onGiveUp,
  words = TUNE_WORDS, seasonMode = 'off',
}) {
  const lockedOut = game.lockedOut || [];
  const amLockedOut = lockedOut.includes(myPlayerId);

  if (game.buzzedBy) {
    if (isMyBuzz) {
      return (
        <div className="mt-6">
          <p className="mb-4 text-center font-display text-xl font-extrabold text-fg-strong">
            You buzzed. Name the anime
          </p>
          <GuessInput
            key={question.id}
            questions={questions}
            onSubmit={onAnswer}
            submitLabel="Lock in"
            seasonMode={seasonMode}
          />
          <p className="mt-3 text-center text-sm text-fg-subtle">
            {words.missLine}
          </p>
        </div>
      );
    }
    const buzzer = players.find((p) => p.id === game.buzzedBy);
    return (
      <div className="mt-6 text-center">
        <div className="mb-3 text-5xl text-pop-blue"><Icon name="bell" /></div>
        <p className="font-display text-xl font-extrabold text-fg-strong">
          {buzzer?.name || 'Someone'} buzzed
        </p>
        <p className="mt-1 text-fg-helper">Hang tight. See if they get it…</p>
      </div>
    );
  }

  const stillIn = players.filter((p) => !lockedOut.includes(p.id));

  return (
    <div className="mt-6">
      <p className="mb-4 text-center text-base text-fg-body">
        {stillIn.length === players.length
          ? 'First one to name it takes the point'
          : `${stillIn.length} still in`}
      </p>

      <Button
        variant="primary"
        size="xl"
        fullWidth
        sound="buzz"
        onClick={onBuzz}
        disabled={amLockedOut || !clipStarted}
      >
        {amLockedOut ? <><Icon name="ban" /> {words.outLabel}</> : <><Icon name="bell" /> Buzz</>}
      </Button>

      {!clipStarted && !amLockedOut && (
        <p className="mt-3 text-center text-sm text-fg-subtle">{words.waitToStart}</p>
      )}

      {/* Held back until the clip has finished (or failed) so it can't be tapped
          out of impatience — but it must appear eventually, or a dead clip has no
          way past it. */}
      {clipDone && (
        <div className="mt-4 text-center">
          <GhostButton onClick={onGiveUp}>Nobody got it. Reveal the answer</GhostButton>
        </div>
      )}
    </div>
  );
}
