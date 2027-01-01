import { Badge, Banner, Card, CardRow, GhostButton, Screen } from '../../../shared/ui';
import RoundSplit from '../../../shared/components/RoundSplit';
import { useSoundCue } from '../../../shared/hooks/useSoundCue';
import { useCountUp } from '../../../shared/hooks/useCountUp';
import NextButton from '../../../shared/components/NextButton';
import { StartBar } from '../../../shared/components/SetupLayout';
import ClueCard from './ClueCard';
import Dial from './Dial';
import PlayerFace from '../../../shared/components/PlayerFace';

// Where the target band and every dial finally sit on the same track.
//
// The picture IS the arithmetic, the way anirank's slopegraph is: a dial inside
// the lime band scored, one outside it did not, and the distance you can see is
// the distance that was measured. Nothing has to be encoded as a number inside a
// marker, and there is no second coordinate system for the two to disagree in.

/**
 * Short marker labels that are actually distinguishable from each other.
 *
 * A fixed two-character slice is the obvious version and it is wrong at a real
 * table: "Gavin" and "Gabe" both render "GA", so the reveal draws two identical
 * badges and nobody can tell which dial was theirs — on the one screen whose
 * whole job is showing people where their guess landed. Grows the prefix until
 * it separates them, and only falls back to a numeral when two players genuinely
 * share a name.
 */
function shortLabels(names) {
  const out = names.map((n) => (n || '?').trim().toUpperCase());
  for (let len = 1; len <= 4; len++) {
    const tries = out.map((n) => n.slice(0, len));
    if (new Set(tries).size === tries.length) return tries;
  }
  // Same name twice — nothing in the string can separate them.
  return out.map((n, i) => `${n.slice(0, 2)}${i + 1}`);
}

// The score ticks up as its dial lands (shared/hooks/useCountUp, which began
// here: the background-tab freeze it guards against is in utils/motion.js).
function ScoreBadge({ points, delayMs }) {
  const shown = useCountUp(points, { delayMs });
  return <Badge tone={points > 0 ? 'lime' : 'neutral'}>+{shown}</Badge>;
}

// `waitingFor` is the online guest's version of the advance buttons: only the
// host moves the room on, so everyone else gets a line naming who they are
// waiting for. Passing it in — rather than teaching this screen about hosts —
// is what keeps it the same dumb component local play renders.
//
// `team` is a pair's running score (rules.teamResult), null in any other game:
// the round's points are then one shared row, not the same number twice.
//
// `onQuit` is local play's way out of a session that has stopped being fun
// before its last round, and this is the only screen it can live on — every
// other one is somebody's turn, and a way out beside a hidden target is a way
// to lose the round by mis-tap. Online passes nothing: leaving a ROOM is the
// Leave button in the shell, which has to clean up a seat this cannot.
export default function RevealScreen({
  spectrum, target, explain, players, psychic, roundScores, abandoned, card = null,
  mode = 'text', isFinalRound, onNext, onResults, waitingFor = null, onQuit = null, seats = null,
  team = null,
}) {
  const nameOf = (id) => players.find((p) => p.id === id)?.name ?? id;
  const playerOf = (id) => players.find((p) => p.id === id) ?? { id, name: nameOf(id) };

  // The target coming out is a moment the whole table shares, so every phone
  // sounds it — a sting rather than right/wrong, since a dial is scored by
  // distance, not marked. An abandoned round has no target to reveal.
  useSoundCue('reveal', abandoned ? null : `${psychic?.id ?? ''}:${target}`);

  // Labels are computed across the WHOLE set rather than per name, because
  // uniqueness is a property of the set — a name cannot know it collides.
  const placed = explain.filter((r) => r.placed);
  const shorts = shortLabels(placed.map((r) => nameOf(r.playerId)));
  const markers = placed.map((r, i) => ({
    playerId: r.playerId,
    value: r.value,
    name: nameOf(r.playerId),
    short: shorts[i],
  }));

  // The advance is pinned to the bottom in a StartBar, PsychicView's way: under
  // the dial and the round's rows it started at 1120px on a Pixel 7's 839
  // with six at the table (playtest 2026-12-10), so the table scrolled to move on.
  const advancing = !waitingFor;

  return (
    <Screen width="split" className={advancing ? 'pb-36!' : ''}>
      <RoundSplit
        left={(
          <>
            <h2 className="mb-6 font-display text-2xl font-extrabold text-fg-strong">
              {abandoned ? 'Round skipped' : 'Reveal'}
            </h2>

            {/* The table's row of faces (WaveSeats), totals already including this
                round — built by the router. */}
            {seats}

            {abandoned && (
              <Banner tone="warning" className="mb-6">
                This round was skipped, so nobody scores.
              </Banner>
            )}

            <Card padding="lg" className="mb-6">
              {card && <ClueCard card={card} size="lg" className="mb-6" />}
              {/* A round abandoned before the psychic ever published has no spectrum
                  to draw — the guess phase cannot open without one, but this screen
                  is also where an abandoned round lands. Guarded rather than
                  defaulted: a dial labelled with a spectrum nobody played is worse
                  than no dial. */}
              {spectrum ? (
                // animate only here: the bands settle, then each dial lands. The
                // other two screens draw the same dial with no motion at all.
                <Dial spectrum={spectrum} target={target} markers={markers} animate={!abandoned} />
              ) : (
                <p className="text-center text-base text-fg-subtle">
                  The round ended before a spectrum was chosen.
                </p>
              )}
              {!abandoned && (
                <p className="mt-4 text-center text-base text-fg-helper">
                  {mode === 'readroom' ? (
                    <>
                      {psychic ? psychic.name : 'The psychic'} put it at{' '}
                      <span className="font-display font-extrabold text-fg-strong">{target}</span>.
                    </>
                  ) : (
                    <>
                      {psychic ? `${psychic.name}'s` : 'The'} target was{' '}
                      <span className="font-display font-extrabold text-fg-strong">{target}</span>.
                    </>
                  )}
                </p>
              )}
            </Card>
          </>
        )}
      >
        {!abandoned && (
          <Card title="This round" padding="sm" className="mb-6">
            {explain.map((r, i) => (
              <CardRow key={r.playerId}>
                <PlayerFace player={playerOf(r.playerId)} />
                <span className="min-w-0 flex-1 truncate font-display text-lg font-extrabold text-fg-strong">
                  {nameOf(r.playerId)}
                </span>
                {/* A player who never dialled scored zero for a completely
                    different reason than one who dialled badly. Drawing them the
                    same way accuses somebody whose tab closed of guessing wrong. */}
                {r.placed ? (
                  <span className="text-sm text-fg-helper">off by {r.distance}</span>
                ) : (
                  <span className="text-sm text-fg-subtle">no dial</span>
                )}
                {/* The same stagger the markers use, so a score arrives just
                    after the dial it is for — the two are one explanation. */}
                {!team && <ScoreBadge points={r.points} delayMs={260 + i * 110} />}
              </CardRow>
            ))}
            {team && (
              <CardRow>
                <span className="min-w-0 flex-1 font-display text-lg font-extrabold text-fg-strong">Team</span>
                <span className="text-sm text-fg-helper">{team.total} of {team.max} so far</span>
                <ScoreBadge points={explain[0]?.points ?? 0} delayMs={260 + explain.length * 110} />
              </CardRow>
            )}
            {psychic && !team && (
              <CardRow>
                <PlayerFace player={psychic} />
                {/* The name keeps its room and the note gives way: with a face
                    in the row, a phone cut the psychic down to "Cad…" while the
                    note beside it stayed whole. */}
                <span className="min-w-0 max-w-[45%] flex-shrink-0 truncate font-display text-lg font-extrabold text-fg-strong">
                  {psychic.name}
                </span>
                <span className="min-w-0 flex-1 truncate text-right text-sm text-fg-helper">psychic (average of everyone else)</span>
                <ScoreBadge
                  points={roundScores[psychic.id] ?? 0}
                  delayMs={260 + explain.length * 110}
                />
              </CardRow>
            )}
          </Card>
        )}

        {waitingFor && (
          <p className="text-center text-base text-fg-helper">{waitingFor}</p>
        )}
      </RoundSplit>
      {advancing && (
        <StartBar width="split" ready status={isFinalRound ? 'That was the last round.' : 'Next: a new psychic.'}>
          {isFinalRound ? (
            <NextButton variant="success" size="lg" onClick={onResults}>
              Final scores
            </NextButton>
          ) : (
            <NextButton variant="primary" size="lg" onClick={onNext}>
              Next round
            </NextButton>
          )}
        </StartBar>
      )}

      {onQuit && (
        <div className="mt-6 text-center">
          <GhostButton onClick={onQuit}>← Leave the game</GhostButton>
        </div>
      )}
    </Screen>
  );
}
