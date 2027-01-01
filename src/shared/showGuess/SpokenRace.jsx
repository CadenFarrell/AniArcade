import { useState } from 'react';
import { Button, Card, GhostButton } from '../ui';
import PlayerFace from '../components/PlayerFace';
import { TUNE_WORDS } from './words';

/**
 * Race on one device, shouted (`localRace: 'shout'`): nobody grabs the phone.
 * The table shouts the answer, someone taps "Someone got it", picks who said it
 * first (rules.claimSpoken — the clip pauses and their speed is measured to
 * that tap), and then the answer comes up for the table to check together
 * (rules.awardSpoken). A wrong call ends the song: the answer is on the screen.
 *
 * Words the playtest bot presses: "Someone got it", "<name> said it first",
 * "Right" ("Show and season" when the season counts), "Just the show", "Wrong", and the shared "Nobody got it. Reveal the answer".
 */
export default function SpokenRace({
  players, lockedOut = [], buzzedBy, question, clipDone, onClaim, onAward, onGiveUp,
  // The line under the title while the table checks it (AniTune: the theme
  // and year), and what this game's prompt is called (./words.js).
  detail = null, words = TUNE_WORDS,
  // The season setting (rules.gradeGuess), 'off' where the frame has no season.
  seasonMode = 'off',
}) {
  const [picking, setPicking] = useState(false);

  if (buzzedBy) {
    const who = players.find((p) => p.id === buzzedBy);
    return (
      <Card padding="lg" className="mt-6 text-center">
        <p className="mb-1 text-sm font-bold text-fg-helper">
          {who?.name} said it first. Was it…
        </p>
        <p className="font-display text-3xl font-bold text-fg-strong [overflow-wrap:anywhere]">
          {question?.animeTitle}
        </p>
        {detail && <p className="mt-1 text-sm text-fg-helper">{detail}</p>}
        {/* Silent: the reveal comes up on the press and sounds the result itself. */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button variant="danger" size="lg" sound={null} onClick={() => onAward(false)}>Wrong</Button>
          <Button variant="success" size="lg" sound={null} onClick={() => onAward(true, { bonus: seasonMode === 'bonus' })}>
            {seasonMode === 'off' ? 'Right' : 'Show and season'}
          </Button>
        </div>
        {seasonMode !== 'off' && (
          <Button
            variant="secondary"
            size="lg"
            sound={null}
            fullWidth
            className="mt-3"
            onClick={() => onAward(seasonMode === 'bonus')}
          >
            Just the show
          </Button>
        )}
      </Card>
    );
  }

  const stillIn = players.filter((p) => !lockedOut.includes(p.id));

  if (picking) {
    return (
      <div className="mt-6">
        <p className="mb-4 text-center font-display text-xl font-extrabold text-fg-strong">Who said it first?</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {stillIn.map((p) => (
            <Button
              key={p.id}
              variant="neutral"
              size="lg"
              fullWidth
              sound="buzz"
              aria-label={`${p.name} said it first`}
              onClick={() => { setPicking(false); onClaim(p.id); }}
              className="justify-start gap-3"
            >
              <PlayerFace player={p} />
              <span className="min-w-0 flex-1 truncate text-left">{p.name}</span>
            </Button>
          ))}
        </div>
        <div className="mt-4 text-center">
          <GhostButton onClick={() => setPicking(false)}>{words.keepGoing}</GhostButton>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <p className="mb-4 text-center text-base text-fg-body">Shout it out. First to name the show takes the point.</p>
      <Button variant="primary" size="xl" fullWidth sound="buzz" onClick={() => setPicking(true)}>
        Someone got it
      </Button>
      {clipDone && (
        <div className="mt-4 text-center">
          <GhostButton onClick={onGiveUp}>Nobody got it. Reveal the answer</GhostButton>
        </div>
      )}
    </div>
  );
}
