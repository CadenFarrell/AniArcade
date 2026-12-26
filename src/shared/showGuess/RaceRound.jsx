import { useEffect } from 'react';
import GuessInput from './GuessInput';
import { Button, GhostButton, Icon } from '../ui';
import PlayerFace from '../components/PlayerFace';
import { TUNE_WORDS } from './words';

// Race mode: the clip plays for the room and everyone is in until they miss.
// Buzzing is committing — the button is your claim on the answer — so a wrong
// guess takes you out of this question and hands the clip back to the rest.
export default function RaceRound({
  players, questions, lockedOut, buzzedBy, clipDone,
  // False until the clip is actually playing: a pad live while the song is
  // still loading (or waiting on a "Play clip" tap) is a buzz on nothing.
  clipStarted = true,
  onBuzz, onAnswer, onGiveUp,
  // What this game's prompt is called (./words.js).
  words = TUNE_WORDS, seasonMode = 'off',
}) {
  // A laptop on the coffee table: number keys buzz the matching pad (1 is the
  // first seat), so a table can crowd a keyboard instead of one trackpad.
  // Ignored while anyone is typing an answer, and for anyone already out.
  useEffect(() => {
    if (buzzedBy || !clipStarted) return undefined;
    const onKey = (e) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target?.closest?.('input, textarea, select, [contenteditable]')) return;
      const n = Number(e.key);
      if (!Number.isInteger(n) || n < 1 || n > players.length) return;
      const p = players[n - 1];
      if (lockedOut.includes(p.id)) return;
      e.preventDefault();
      onBuzz(p.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [buzzedBy, clipStarted, players, lockedOut, onBuzz]);

  if (buzzedBy) {
    const player = players.find((p) => p.id === buzzedBy);
    return (
      <div className="mt-6">
        <p className="mb-4 text-center font-display text-xl font-extrabold text-fg-strong">
          {player?.name} buzzed. Name the anime
        </p>
        <GuessInput
          key={buzzedBy}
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

  const stillIn = players.filter((p) => !lockedOut.includes(p.id));

  return (
    <div className="mt-6">
      <p className="mb-4 text-center text-base text-fg-body">
        {!clipStarted
          ? words.waitToStart
          : stillIn.length === players.length
            ? 'First one to name it takes the point'
            : `${stillIn.length} still in`}
      </p>

      {/* Full-width pads, each with its player's face and key number, so a
          crowd round one phone finds their own pad at a glance. */}
      <div className="grid gap-3 sm:grid-cols-2">
        {players.map((p, i) => {
          const out = lockedOut.includes(p.id);
          return (
            <Button
              key={p.id}
              variant="primary"
              size="xl"
              fullWidth
              sound="buzz"
              onClick={() => onBuzz(p.id)}
              disabled={out || !clipStarted}
              className="relative min-h-20 justify-start gap-3"
            >
              <PlayerFace player={p} className={out ? 'grayscale' : ''} />
              <span className="min-w-0 flex-1 truncate text-left">
                <Icon name={out ? 'ban' : 'bell'} label={out ? 'Out' : 'Buzz'} /> {p.name}
              </span>
              {i < 9 && (
                <kbd aria-hidden="true" className="absolute top-1.5 right-1.5 hidden rounded-md border border-current px-1.5 font-display text-xs sm:inline">
                  {i + 1}
                </kbd>
              )}
            </Button>
          );
        })}
      </div>

      {/* Held back until the clip has finished (or failed outright) so it can't
          be tapped out of impatience three seconds in — but it must appear
          eventually, or a dead clip has no way past it. */}
      {clipDone && (
        <div className="mt-4 text-center">
          <GhostButton onClick={onGiveUp}>Nobody got it. Reveal the answer</GhostButton>
        </div>
      )}
    </div>
  );
}
