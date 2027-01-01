import { useEffect, useMemo, useRef, useState } from 'react';
import ClipPlayer from './ClipPlayer';
import RaceRound from '../../../shared/showGuess/RaceRound';
import RoundSplit from '../../../shared/components/RoundSplit';
import SpokenRace from '../../../shared/showGuess/SpokenRace';
import SongHints from './SongHints';
import SelfReport from '../../../shared/components/SelfReport';
import SimultaneousRound from '../../../shared/showGuess/SimultaneousRound';
import QuestionReveal from '../../../shared/showGuess/QuestionReveal';
import SongDetails from './SongDetails';
import { themeAndYear } from '../utils/labels';
import { useShowGuessRound } from '../../../shared/showGuess/useShowGuessRound';
import { isRace, hasLives, isEliminated, songMultiplier, livePlayerIds, lostOn } from '../rules';
import { usePrimedAudio } from '../hooks/usePrimedAudio';
import { formatPoints } from '../../../shared/utils/deadline';
import { Backdrop, Badge, Button, GhostButton, Screen, TimerBar } from '../../../shared/ui';
import Lives from '../../../shared/showGuess/Lives';
import { useSoundCue } from '../../../shared/hooks/useSoundCue';
import { useConfirm } from '../../../shared/hooks/useConfirm';
import PlayerRow from '../../../shared/components/PlayerRow';
import RoundHeader from '../../../shared/components/RoundHeader';

// Orchestrates one round: scoreboard, clip, and whichever mode's input area is
// in play. All the game logic lives in ../rules.js via useShowGuessRound — this
// component only decides what to render for the current phase.
//
// onBackToSetup re-deals with the same players. Leaving the game entirely is not
// this component's business: LocalGame renders the one fixed "Hub" button
// over every local view, so the exit stays in the same corner on all of them.
export default function AniTuneRound({
  round, players, questions, playbackRate = 1, mode, settings = {},
  initialState = null, onProgress, onFinish, onBackToSetup,
  // One device: how a race is buzzed ('buzz' pads or 'shout'), how everyone
  // answers ('private' handoffs or 'aloud' with a tick list), and the hint
  // ladder. See prefs.js.
  localRace = 'buzz', localEntry = 'private', hints = false,
}) {
  const {
    state, activeId, isLastQuestion, clock, setQuestion, openWindow,
    buzz, resolveBuzz, giveUp, startGuessing, beginEntry, submitAnswer, advance,
    claimSpoken, awardSpoken, selfReport, skipSong,
  } = useShowGuessRound(players, mode, round.length, settings, initialState);
  // One <audio> for the whole round (hooks/usePrimedAudio): once a phone has
  // played song 1, every later song can start without a tap.
  const sharedAudio = usePrimedAudio();
  const { ask, dialog } = useConfirm();
  // The clip plays the whole guessing window (ClipPlayer's note). Untimed, the
  // same number is how long before "Nobody got it" is offered.
  const windowSeconds = settings.guessSeconds ?? 20;
  // Out-loud everyone-guesses: whether this song's answer is up for ticking.
  // Keyed by the song, so the next one starts covered.
  const [checkingFor, setCheckingFor] = useState(-1);
  const aloud = !isRace(mode) && localEntry === 'aloud' && players.length > 1;
  const doubled = songMultiplier(state) > 1;

  // Hand every state change up so LocalGame can save it. Here rather than in the
  // hook because the hook is the online twin's shape too, and only local play
  // has somewhere to put it.
  useEffect(() => { onProgress?.(state); }, [state, onProgress]);

  // Which question's clip has nothing left to give — either its window ran out
  // or it never loaded at all. Stored as an index rather than a flag so it
  // resets itself on the next question without an effect.
  const [clipDoneIndex, setClipDoneIndex] = useState(-1);
  // Which question's clip is actually playing (race pads wait for it), and how
  // much of its window has been heard (the hints). Index-keyed like clipDone.
  const [clipStartedIndex, setClipStartedIndex] = useState(-1);
  const [heard, setHeard] = useState({ index: -1, fraction: 0 });
  const preloadRef = useRef(null);

  const question = round[state.index];
  const revealed = state.phase === 'revealed';
  // The clip holds while a buzzed player answers and while the device is being
  // handed over; the person actually typing may replay it.
  const paused = state.phase === 'buzzed' || state.phase === 'handoff';
  const clipDone = clipDoneIndex === state.index;
  const clipStarted = clipStartedIndex === state.index;
  const heardFraction = heard.index === state.index ? heard.fraction : 0;
  const race = isRace(mode);
  const lastManStanding = hasLives(mode);

  // A buzzed answer that misses locks that player out: on the one shared
  // device, the table hears it. Keyed on how many are out this question, so
  // each miss sounds once.
  const outCount = state.lockedOut?.length ?? 0;
  useSoundCue('wrong', race && outCount ? `${state.index}:${outCount}` : null);

  // The expiry rule needs the question to grade the blank answers it records,
  // and it fires from a timer rather than from a handler — so hand the current
  // one down rather than making the hook reach back up for it.
  useEffect(() => { setQuestion(question); }, [question, setQuestion]);

  // Warm the next clip — metadata alone took ~2s in testing, which would
  // otherwise be dead air between questions. Delayed rather than immediate:
  // the CDN 503s under concurrent requests, and the clip being played right
  // now must win that race.
  useEffect(() => {
    const next = round[state.index + 1];
    if (!next) return;
    const timer = setTimeout(() => {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.src = next.audioUrl;
      preloadRef.current = audio;
    }, 4000);
    return () => {
      clearTimeout(timer);
      if (preloadRef.current) { preloadRef.current.src = ''; preloadRef.current = null; }
    };
  }, [state.index, round]);

  // Lives can end the round early, so "is this the last one" is a question only
  // the rules can answer — nextQuestion reports it, and a finished patch is
  // empty, which is how a last-one-standing round stops without running the
  // remaining clips.
  const next = () => {
    if (advance()) {
      onFinish({
        scores: state.scores,
        lives: state.lives,
        eliminated: state.eliminated,
        eliminatedAt: state.eliminatedAt ?? {},
        // Every settled song (rules.settle), for the results' awards.
        log: state.log ?? [],
        // How many clips actually played. Not round.length: Lives can finish the
        // round early, leaving dealt-but-unheard questions the recap must not
        // list.
        playedCount: state.index + 1,
      });
    }
  };

  const ranked = useMemo(
    () => [...players].sort((a, b) => (state.scores[b.id] || 0) - (state.scores[a.id] || 0)),
    [players, state.scores]
  );

  if (!question) return null;

  return (
    <>
      <Backdrop />
      <Screen width="split">
        <RoundSplit
          left={(
            <>
              {/* Scoreboard, as the row of faces, best first — nobody takes turns in
                  AniTune, so the row is a live leaderboard rather than a rotation. In
                  Lives the hearts matter more than the points, so they sit under each
                  face, and a knocked-out player's face dims rather than leaving the
                  row — being out is a standing, not an absence. */}
              <PlayerRow
                players={ranked}
                activeId={activeId}
                label="Scores"
                dimIds={lastManStanding ? ranked.filter((p) => isEliminated(state, p.id)).map((p) => p.id) : []}
                score={(p) => formatPoints(state.scores[p.id] || 0)}
                status={lastManStanding ? (p) => (
                  <Lives count={isEliminated(state, p.id) ? 0 : state.lives?.[p.id]} className="text-pop-red" />
                ) : undefined}
              />

              <RoundHeader
                title={race ? (localRace === 'shout' ? 'Shout it' : 'Buzz in') : lastManStanding ? 'Last one standing' : 'Everyone guesses'}
                tag={`Song ${state.index + 1}/${round.length}`}
                hint={doubled ? 'Final song: double points' : undefined}
              />

              <ClipPlayer
                key={question.id}
                src={question.audioUrl}
                windowSeconds={windowSeconds}
                shared={sharedAudio}
                fraction={question.clipFraction}
                playbackRate={playbackRate}
                revealed={revealed}
                paused={paused}
                // The scoring window opens with the music, not with the deal — the
                // clip can take seconds to load off a cold CDN, and starting the clock
                // before anyone can hear anything would score patience.
                onStarted={() => { setClipStartedIndex(state.index); openWindow(); }}
                onWindowEnded={() => setClipDoneIndex(state.index)}
                onProgress={(fraction) => setHeard({ index: state.index, fraction })}
                onSkip={skipSong}
                // A clip the CDN never served would otherwise strand race mode: with
                // nothing to listen to and no window to run out, the only way on
                // would be for every player to deliberately buzz and miss.
                onUnplayable={() => setClipDoneIndex(state.index)}
              />

              {/* The guess clock, distinct from the clip's own progress bar above:
                  that one is how much song is left, this is how long you have. They
                  are deliberately different lengths. */}
              {!revealed && state.deadlineAt != null && (
                <TimerBar
                  exact
                  className="mt-4"
                  secondsLeft={clock.secondsLeft}
                  fraction={clock.fraction}
                  label={state.phase === 'buzzed' ? 'Time to answer' : 'Time to guess'}
                />
              )}

              {/* Timed off what the table has HEARD, not off a running clock, so the
                  ladder works in every mode: pass-the-device and out-loud rounds have
                  no shared clock while the song plays, and used to get no hints. */}
              {hints && !revealed && (
                <SongHints question={question} players={players} fraction={heardFraction} />
              )}
            </>
          )}
        >
          {!revealed && race && localRace === 'shout' && (
            <SpokenRace
              players={players}
              lockedOut={state.lockedOut}
              buzzedBy={state.buzzedBy}
              question={question}
              detail={themeAndYear(question)}
              clipDone={clipDone}
              onClaim={claimSpoken}
              onAward={awardSpoken}
              onGiveUp={giveUp}
            />
          )}

          {!revealed && race && localRace !== 'shout' && (
            <RaceRound
              players={players}
              questions={questions}
              lockedOut={state.lockedOut}
              buzzedBy={state.buzzedBy}
              clipDone={clipDone}
              // No buzzing a song nobody can hear yet (a clip still loading, or
              // waiting on a "Play clip" tap).
              clipStarted={clipStarted || clipDone}
              onBuzz={buzz}
              onAnswer={(guess) => resolveBuzz(question, guess)}
              onGiveUp={giveUp}
            />
          )}

          {!revealed && aloud && (
            checkingFor === state.index ? (
              <div className="mt-6">
                <div className="relative mb-6 rounded-pop border border-ink bg-surface px-5 pt-8 pb-5 text-center shadow-pop-sm">
                  <span className="absolute -top-px -left-px rounded-tl-pop rounded-br-pop border border-ink bg-ink px-2.5 py-1 font-display text-xs font-bold text-paper">
                    The answer
                  </span>
                  <p className="font-display text-3xl font-bold text-fg-strong [overflow-wrap:anywhere]">
                    {question.animeTitle}
                  </p>
                </div>
                <SelfReport
                  key={state.index}
                  players={players.filter((p) => livePlayerIds(state, players.map((x) => x.id)).includes(p.id))}
                  onDone={selfReport}
                />
              </div>
            ) : (
              <div className="mt-6">
                <p className="mb-4 text-center text-base text-fg-body">
                  Everyone say which anime it is, then check together.
                </p>
                <Button variant="primary" size="lg" fullWidth onClick={() => setCheckingFor(state.index)}>
                  Show the answer
                </Button>
              </div>
            )
          )}

          {!revealed && !race && !aloud && (
            <SimultaneousRound
              players={players}
              questions={questions}
              phase={state.phase}
              entryOrder={state.entryOrder}
              entryIndex={state.entryIndex}
              answers={state.answers}
              lives={lastManStanding ? state.lives : null}
              eliminated={state.eliminated}
              onStartGuessing={startGuessing}
              onReady={beginEntry}
              onSubmit={(text) => submitAnswer(question, text)}
            />
          )}

          {revealed && (
            <QuestionReveal
              question={question}
              details={<SongDetails question={question} />}
              mode={mode}
              players={players}
              answers={state.answers}
              windowMs={state.windowMs}
              lives={lastManStanding ? state.lives : null}
              lostIds={lostOn(state, state.index)}
              eliminated={state.eliminated}
              multiplier={songMultiplier(state)}
              onNext={next}
              nextLabel={isLastQuestion ? 'See results →' : 'Next song →'}
            />
          )}
        </RoundSplit>
        <div className="mt-6 text-center">
          {/* Asks first: it ends the game and throws away its save, one tap
              from the Next button. The same pause screen HubButton asks with,
              since this leaves the game as surely as Hub does. */}
          <GhostButton
            onClick={() => ask({
              kind: 'pause',
              title: 'Back to setup?',
              message: 'This game ends, and its scores are lost.',
              confirmLabel: 'Back to setup',
              onConfirm: onBackToSetup,
            })}
          >
            ← Back to setup
          </GhostButton>
        </div>
      </Screen>
      {dialog}
    </>
  );
}
