import { useEffect, useMemo, useRef, useState } from 'react';
import FrameView from './FrameView';
import FrameLayout from './FrameLayout';
import FrameDetails from './FrameDetails';
import RaceRound from '../../../shared/showGuess/RaceRound';
import SpokenRace from '../../../shared/showGuess/SpokenRace';
import SimultaneousRound from '../../../shared/showGuess/SimultaneousRound';
import QuestionReveal from '../../../shared/showGuess/QuestionReveal';
import Lives from '../../../shared/showGuess/Lives';
import { useShowGuessRound } from '../../../shared/showGuess/useShowGuessRound';
import SelfReport from '../../../shared/components/SelfReport';
import PlayerRow from '../../../shared/components/PlayerRow';
import RoundHeader from '../../../shared/components/RoundHeader';
import {
  isRace, hasLives, isEliminated, songMultiplier, livePlayerIds, lostOn, windowFraction, zoomStep, ZOOM_STEPS,
} from '../rules';
import { FRAME_WORDS } from '../words';
import { formatPoints } from '../../../shared/utils/deadline';
import { callLeft } from '../../../shared/utils/matchOpening';
import { useDeadline } from '../../../shared/hooks/useDeadline';
import { useSoundCue } from '../../../shared/hooks/useSoundCue';
import { useConfirm } from '../../../shared/hooks/useConfirm';
import { Backdrop, Button, GhostButton, Screen, TimerBar } from '../../../shared/ui';

// The last step is the whole frame; from then on "Nobody got it" is offered.
const WHOLE = ZOOM_STEPS[ZOOM_STEPS.length - 1].at;

// One local round: the scoreboard, the frame, and whichever mode's input is in
// play. The round's logic is the shared rules (via useShowGuessRound) — this
// only decides what to draw for the phase, and how far the frame has zoomed.
//
// How far it has zoomed is the answer window's own clock (rules.windowFraction),
// so the crop a player sees and the speed they are scored on cannot disagree:
//   - Race: the window opens the moment the frame is on screen, for everyone.
//   - Pass the device: each player's window opens when the device reaches
//     them, and the frame stays covered in between — so everyone meets it at
//     its tightest crop, and nobody watches it widen over another's shoulder.
//   - Say it out loud: no window (nobody is timed); the frame widens on a
//     clock of its own from the moment it loads, until the table checks.
export default function AniFrameRound({
  round, players, questions, mode, settings = {},
  initialState = null, onProgress, onFinish, onBackToSetup,
  localRace = 'buzz', localEntry = 'private',
}) {
  const {
    state, activeId, isLastQuestion, clock, setQuestion, openWindow,
    buzz, resolveBuzz, giveUp, startGuessing, beginEntry, submitAnswer, advance,
    claimSpoken, awardSpoken, selfReport, skipSong,
  } = useShowGuessRound(players, mode, round.length, settings, initialState);
  const { ask, dialog } = useConfirm();
  const windowMs = (settings.guessSeconds ?? 20) * 1000;

  const question = round[state.index];
  const revealed = state.phase === 'revealed';
  const race = isRace(mode);
  const lastManStanding = hasLives(mode);
  const aloud = !race && localEntry === 'aloud' && players.length > 1;
  const privateEntry = !race && !aloud;
  const doubled = songMultiplier(state) > 1;
  const seasonMode = state.seasonMode ?? 'off';
  // Out loud the answer is on screen: with no season to check, none is asked for.
  const spokenSeason = question?.season ? seasonMode : 'off';

  useEffect(() => { onProgress?.(state); }, [state, onProgress]);
  useEffect(() => { setQuestion(question); }, [question, setQuestion]);

  // Which frame has loaded or failed on this device, by index, so each resets
  // with the next question without an effect.
  const [loadedIndex, setLoadedIndex] = useState(-1);
  const [failedIndex, setFailedIndex] = useState(-1);
  const loaded = loadedIndex === state.index;
  const failed = failedIndex === state.index;
  // Out loud: when this frame started widening, and whether the table has
  // asked to see the answer.
  const [aloudStart, setAloudStart] = useState({ index: -1, at: null });
  const [checkingFor, setCheckingFor] = useState(-1);
  const aloudAt = aloudStart.index === state.index ? aloudStart.at : null;
  const aloudClock = useDeadline(aloud && aloudAt != null ? aloudAt + windowMs : null, { windowMs, tickMs: 100 });

  // "Now" as the round's own ticking clock reads it (useDeadline re-reads the
  // time every 100ms while a deadline runs), never Date.now() in render.
  const fraction = aloud
    ? (aloudAt != null ? aloudClock.fraction : 0)
    : windowFraction(state, state.deadlineAt != null ? state.deadlineAt - clock.remainingMs : 0);
  const step = aloud && checkingFor === state.index ? ZOOM_STEPS.length - 1 : zoomStep(fraction);
  const wholeShown = failed || (fraction != null && fraction >= WHOLE);

  // On the one shared device the table hears a race miss.
  const outCount = state.lockedOut?.length ?? 0;
  useSoundCue('wrong', race && outCount ? `${state.index}:${outCount}` : null);

  // Warm the next frame while this one is played: a 50 KB image is quick, but
  // not instant on a phone, and the zoom should start with the picture.
  useEffect(() => {
    const next = round[state.index + 1];
    if (!next?.stillUrl) return;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = next.stillUrl;
  }, [state.index, round]);

  // The first frame stays covered, and its window shut, until the match's title card has gone.
  const [carded, setCarded] = useState(() => callLeft() > 0);
  const cardTimer = useRef(null);
  useEffect(() => {
    if (!carded) return undefined;
    const id = setTimeout(() => setCarded(false), callLeft());
    return () => clearTimeout(id);
  }, [carded]);
  useEffect(() => () => clearTimeout(cardTimer.current), []);

  const startFrame = () => {
    setLoadedIndex(state.index);
    // The race window opens with the picture, not with the deal: timing a
    // frame that is still loading would score patience.
    openWindow();
    if (aloud) setAloudStart({ index: state.index, at: Date.now() });
  };
  const onFrameLoad = () => {
    const card = callLeft();
    if (card > 0) cardTimer.current = setTimeout(startFrame, card);
    else startFrame();
  };

  const next = () => {
    if (advance()) {
      onFinish({
        scores: state.scores,
        lives: state.lives,
        eliminated: state.eliminated,
        eliminatedAt: state.eliminatedAt ?? {},
        log: state.log ?? [],
        // Lives can finish early: the frames after this were dealt, never shown.
        playedCount: state.index + 1,
      });
    }
  };

  const ranked = useMemo(
    () => [...players].sort((a, b) => (state.scores[b.id] || 0) - (state.scores[a.id] || 0)),
    [players, state.scores]
  );

  if (!question) return null;

  // Covered between hands in pass-the-device, and before the first hand-over.
  const hidden = carded || (privateEntry && !revealed && state.phase !== 'entry');
  const current = players.find((p) => p.id === state.entryOrder?.[state.entryIndex]);

  return (
    <>
      <Backdrop />
      {/* lg: from md up the frame and its controls sit side by side
          (FrameLayout); on a phone the width changes nothing. */}
      <Screen width="lg">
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
          tag={`Frame ${state.index + 1}/${round.length}`}
          hint={doubled ? 'Final frame: double points' : undefined}
        />

        <FrameLayout
          frame={(
            <FrameView
              key={question.id}
              question={question}
              step={step}
              // Checking an out-loud frame is a reveal: the answer is on screen,
              // and the zoom pips have nothing left to count.
              revealed={revealed || (aloud && checkingFor === state.index)}
              // Capped to the screen's height by what surrounds it in this phase
              // (FrameView's FIT_CHROME); a phone's reveal keeps the whole width.
              fit={revealed ? 'reveal' : aloud && checkingFor === state.index ? 'check' : 'live'}
              hidden={hidden}
              hiddenNote={carded && !privateEntry ? 'Get ready…' : state.phase === 'handoff' && current ? `Hidden until ${current.name} has the device` : 'Hidden until your turn'}
              onLoad={onFrameLoad}
              onError={() => setFailedIndex(state.index)}
            />
          )}
        >
          {!revealed && state.deadlineAt != null && (
            <TimerBar
              exact
              className="mt-4"
              secondsLeft={clock.secondsLeft}
              fraction={clock.fraction}
              label={state.phase === 'buzzed' ? 'Time to answer' : 'Time to guess'}
            />
          )}

          {!revealed && race && localRace === 'shout' && (
            <SpokenRace
              players={players}
              lockedOut={state.lockedOut}
              buzzedBy={state.buzzedBy}
              question={question}
              detail={[spokenSeason !== 'off' && `Season ${question.season}`, question.year].filter(Boolean).join(', ') || null}
              seasonMode={spokenSeason}
              clipDone={wholeShown}
              onClaim={claimSpoken}
              onAward={awardSpoken}
              onGiveUp={giveUp}
              words={FRAME_WORDS}
            />
          )}

          {!revealed && race && localRace !== 'shout' && (
            <RaceRound
              players={players}
              questions={questions}
              lockedOut={state.lockedOut}
              buzzedBy={state.buzzedBy}
              clipDone={wholeShown}
              // No buzzing a frame nobody can see yet.
              clipStarted={loaded || failed}
              onBuzz={buzz}
              onAnswer={(guess, season) => resolveBuzz(question, guess, season)}
              seasonMode={seasonMode}
              onGiveUp={giveUp}
              words={FRAME_WORDS}
            />
          )}

          {!revealed && aloud && (
            checkingFor === state.index ? (
              // The answer sits inside the "Who got it?" card rather than in a
              // stamped card of its own above it: under a full-width 16:9 frame,
              // the two cards pushed "Done" past a 412×915 phone's fold (the
              // 2026-12-10 playtest), and the tick list is what the answer is for.
              <div className="mt-5">
                <SelfReport
                  key={state.index}
                  players={players.filter((p) => livePlayerIds(state, players.map((x) => x.id)).includes(p.id))}
                  onDone={selfReport}
                  bonusTitle={spokenSeason === 'bonus' ? 'Who got the season too?' : null}
                  hint={(
                    <>
                      <span className="mb-1 block font-display text-2xl font-bold text-fg-strong [overflow-wrap:anywhere]">
                        {question.animeTitle}
                      </span>
                      {spokenSeason !== 'off' && <span className="mb-1 block">Season {question.season}</span>}
                      {spokenSeason === 'required' ? 'Tick everyone who said the show and the season.' : 'Tick everyone who said it.'}
                    </>
                  )}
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

          {!revealed && privateEntry && (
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
              onSubmit={(text, season) => submitAnswer(question, text, season)}
              seasonMode={seasonMode}
              words={FRAME_WORDS}
            />
          )}

          {/* A frame this device could not load: the race has its own "Nobody
              got it" once the frame counts as shown; everyone else needs a way
              past a picture nobody can see, and it charges nobody a life. */}
          {!revealed && failed && !race && (
            <div className="mt-4 text-center">
              <GhostButton onClick={skipSong}>Skip this frame</GhostButton>
            </div>
          )}

          {revealed && (
            <QuestionReveal
              question={question}
              details={<FrameDetails question={question} />}
              mode={mode}
              players={players}
              answers={state.answers}
              windowMs={state.windowMs}
              lives={lastManStanding ? state.lives : null}
              lostIds={lostOn(state, state.index)}
              eliminated={state.eliminated}
              multiplier={songMultiplier(state)}
              onNext={next}
              nextLabel={isLastQuestion ? 'See results →' : 'Next frame →'}
            />
          )}
        </FrameLayout>

        <div className="mt-6 text-center">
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
