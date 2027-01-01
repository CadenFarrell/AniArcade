import { useEffect, useMemo, useRef, useState } from 'react';
import { useAniFrameRoom } from './hooks/useAniFrameRoom';
import { useStillsIndex } from '../../shared/hooks/useStillsIndex';
import {
  isRace, hasLives, isEliminated, livePlayerIds, lostOn, songMultiplier, windowFraction, zoomStep, ZOOM_STEPS,
} from './rules';
import { suggestionPool } from './deal';
import { FRAME_WORDS } from './words';
import RoomSetup from '../../shared/components/RoomSetup';
import descriptor from './index';
import { countShows } from '../../shared/utils/profileStats';
import { formatPoints } from '../../shared/utils/deadline';
import OnlineLobby from './components/OnlineLobby';
import FrameView from './components/FrameView';
import FrameLayout from './components/FrameLayout';
import FrameDetails from './components/FrameDetails';
import AniFrameResults from './components/AniFrameResults';
import OnlineRaceRound from '../../shared/showGuess/OnlineRaceRound';
import OnlineSimultaneousRound from '../../shared/showGuess/OnlineSimultaneousRound';
import QuestionReveal from '../../shared/showGuess/QuestionReveal';
import Lives from '../../shared/showGuess/Lives';
import WaitingScreen from '../../shared/components/WaitingScreen';
import RoomShell from '../../shared/components/RoomShell';
import PlayerRow from '../../shared/components/PlayerRow';
import RoundHeader from '../../shared/components/RoundHeader';
import { useDeadline } from '../../shared/hooks/useDeadline';
import { useSoundCue } from '../../shared/hooks/useSoundCue';
import { Backdrop, HubButton, Icon, Screen, TimerBar } from '../../shared/ui';

// How long a phone waits on a frame that will not load before telling the room
// it is ready anyway. The room's start waits for every phone, so one phone on a
// dead connection would otherwise hold the frame back from everybody.
const READY_TIMEOUT_MS = 8000;

// The last zoom step is the whole frame; from then "Nobody got it" is offered.
const WHOLE = ZOOM_STEPS[ZOOM_STEPS.length - 1].at;

// The online view-router. The round is the shared "name the show" room; what
// is AniFrame's is the frame's sync:
//
//   1. Every phone loads the frame (hidden), then tells the room it is ready —
//      or does so anyway after READY_TIMEOUT_MS, or on a failed load.
//   2. Once everyone active is ready, one phone stamps a shared start a few
//      seconds ahead (the shared hook's clipStartAt; "clip" there is the prompt).
//   3. At that instant the frame uncovers on every phone together and the
//      answer window opens; each phone derives the zoom step from the window
//      on the server-corrected clock, so every crop matches.
export default function OnlineGame({ onBack, onExit }) {
  const room = useAniFrameRoom();
  const index = useStillsIndex();
  const g = room.view === 'round' ? room.game : null;
  const question = g ? room.round?.[g.index] : null;

  // This phone's frame for the current question: loaded, failed, or neither.
  // Keyed by question index so each resets with the next without an effect.
  const [frameState, setFrameState] = useState({ index: -1, state: null });
  const frameFor = frameState.index === g?.index ? frameState.state : null;

  // Ready once per question, on load, on failure, or on the timeout.
  const readyForRef = useRef(-1);
  const sayReady = () => {
    if (!g || readyForRef.current === g.index) return;
    readyForRef.current = g.index;
    room.markReady();
  };
  useEffect(() => {
    if (!g || g.clipStartAt != null || g.phase === 'revealed') return undefined;
    const timer = setTimeout(() => {
      if (readyForRef.current === g.index) return;
      readyForRef.current = g.index;
      room.markReady();
    }, READY_TIMEOUT_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.index, g?.clipStartAt, g?.phase]);

  // Once every device is ready, stamp the shared start (a transaction, so only
  // the first stamp sticks). Ref-guarded to one write per question per device.
  const startWriterRef = useRef(null);
  useEffect(() => {
    if (!g || g.phase !== 'listening' || g.clipStartAt != null || !room.allReady) return;
    if (startWriterRef.current === g.index) return;
    startWriterRef.current = g.index;
    room.setClipStart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, room.allReady]);

  // The shared start, ticking: the frame stays covered until it passes.
  const startClock = useDeadline(g?.clipStartAt ?? null, { offsetMs: room.serverOffset, tickMs: 100 });
  const uncovered = g?.clipStartAt != null && startClock.expired;

  // Warm the next frame while this one is played.
  useEffect(() => {
    const next = g ? room.round?.[g.index + 1] : null;
    if (!next?.stillUrl) return;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = next.stillUrl;
  }, [g, room.round]);

  // What the guess box suggests: every show in the pack and on the table's
  // lists (deal.suggestionPool) — every device loads the pack's index itself,
  // so none of it rides the room.
  const suggestions = useMemo(
    () => [...(room.round ?? []), ...suggestionPool(room.players, index)],
    [room.round, room.players, index]
  );

  // Race mode's two table events, as AniTune's: someone else's buzz rings on
  // every phone; being locked out is mine alone.
  useSoundCue('buzz', g?.buzzedBy && g.buzzedBy !== room.myPlayerId ? `${g.index}:${g.buzzedBy}` : null);
  useSoundCue('wrong', g?.lockedOut?.includes(room.myPlayerId) ? `${g.index}:out` : null);

  if (!room.roomCode) {
    return (
      <>
        <HubButton onClick={onExit} />
        <RoomSetup
          game={descriptor}
          room={room}
          onBack={onBack}
          tone="rust"
          stat={(p) => `${countShows(p)} shows`}
        />
      </>
    );
  }

  const shell = (children, opts) => <RoomShell room={room} onExit={onExit} matchCall={Boolean(room.view === 'round' && room.game && room.round)} seats={room.seatIds} {...opts}>{children}</RoomShell>;

  if (!room.view) return shell(<WaitingScreen title="Loading room…" />);

  if (room.view === 'lobby') return shell(<OnlineLobby room={room} index={index} />, { codeInPage: true });

  if (room.view === 'preparing') {
    const p = room.prepProgress;
    return shell(
      <>
        <Backdrop />
        <Screen center className="text-center">
          <div className="mb-5 text-7xl text-pop-rust"><Icon name="grid" /></div>
          <h2 className="mb-3 font-display text-3xl font-extrabold text-fg-strong">
            {room.isPreparing ? 'Dealing frames…' : 'Host is dealing frames…'}
          </h2>
          {room.isPreparing && p ? (
            <div className="mx-auto w-full max-w-sm">
              <p className="mb-2 text-base text-fg-body">Loading frames… {p.done}/{p.total}</p>
              <div className="h-4 w-full overflow-hidden rounded-pop-sm border border-ink bg-surface-2">
                <div
                  className="h-full bg-pop-rust transition-[width]"
                  style={{ width: `${(p.done / Math.max(p.total, 1)) * 100}%` }}
                />
              </div>
            </div>
          ) : (
            <p className="text-lg text-fg-body">The game is about to start.</p>
          )}
        </Screen>
      </>
    );
  }

  if (room.view === 'round' && g && room.round) {
    const { round } = room;
    if (!question) return shell(<WaitingScreen title="Loading frame…" />);

    const revealed = g.phase === 'revealed';
    const race = isRace(g.mode);
    const lastManStanding = hasLives(g.mode);
    const survivors = livePlayerIds(g, room.activeIds);
    const isLast = g.index + 1 >= round.length
      || (lastManStanding && room.players.length > 1 && survivors.length <= 1);

    // "Now" on the server clock, as the room's own ticking deadline reads it.
    const serverNow = g.deadlineAt != null ? g.deadlineAt - room.clock.remainingMs : null;
    const fraction = windowFraction(g, serverNow);
    const step = zoomStep(fraction);
    const wholeShown = fraction != null && fraction >= WHOLE;
    const waitingOn = room.activePlayers
      .filter((p) => p.id !== room.myPlayerId && !g.ready?.[p.id])
      .map((p) => p.name);
    const hiddenNote = g.clipStartAt != null
      ? `Get ready… ${Math.max(1, startClock.secondsLeft)}`
      : g.ready?.[room.myPlayerId] && waitingOn.length
        ? `Waiting for ${waitingOn.join(', ')}`
        : 'Loading the frame…';
    const ranked = [...room.players].sort((a, b) => (g.scores[b.id] || 0) - (g.scores[a.id] || 0));

    return shell(
      <>
        <Backdrop />
        {/* lg: frame and controls side by side from md up (FrameLayout). */}
        <Screen width="lg">
          <PlayerRow
            players={ranked}
            activeId={g.buzzedBy ?? null}
            youId={room.myPlayerId}
            label="Scores"
            dimIds={ranked
              .filter((p) => room.departedIds.includes(p.id) || (lastManStanding && isEliminated(g, p.id)))
              .map((p) => p.id)}
            score={(p) => formatPoints(g.scores[p.id] || 0)}
            status={(p) => (room.departedIds.includes(p.id)
              ? <span className="font-display text-[0.625rem] font-bold text-fg-helper">left</span>
              : lastManStanding
                ? <Lives count={isEliminated(g, p.id) ? 0 : g.lives?.[p.id]} className="text-pop-red" />
                : null)}
          />

          <RoundHeader
            title={race ? 'Buzz in' : lastManStanding ? 'Last one standing' : 'Everyone guesses'}
            tag={`Frame ${g.index + 1}/${round.length}`}
            hint={songMultiplier(g) > 1 ? 'Final frame: double points' : undefined}
          />

          <FrameLayout
            frame={(
              <FrameView
                key={question.id}
                question={question}
                step={step}
                revealed={revealed}
                fit={revealed ? 'reveal' : 'live'}
                hidden={!revealed && !uncovered}
                hiddenNote={hiddenNote}
                // No skip in a room: one phone's bad load is not the table's.
                failedNote="Your device couldn’t load it. You can still guess."
                onLoad={() => { setFrameState({ index: g.index, state: 'loaded' }); sayReady(); }}
                onError={() => { setFrameState({ index: g.index, state: 'failed' }); sayReady(); }}
              />
            )}
          >
            {/* Not under the "Get ready…" cover: the deadline already counts
                the countdown, so the bar read 12s on a 10-second window. */}
            {!revealed && uncovered && g.deadlineAt != null && (
              <TimerBar
                exact
                className="mt-4"
                secondsLeft={room.clock.secondsLeft}
                fraction={room.clock.fraction}
                label={g.phase === 'buzzed' ? 'Time to answer' : 'Time to guess'}
              />
            )}

            {!revealed && race && (
              <OnlineRaceRound
                players={room.activePlayers}
                questions={suggestions}
                question={question}
                game={g}
                myPlayerId={room.myPlayerId}
                isMyBuzz={room.isMyBuzz}
                clipStarted={uncovered}
                clipDone={wholeShown || (frameFor === 'failed' && uncovered)}
                onBuzz={room.buzz}
                onAnswer={(guess, season) => room.resolveBuzz(question, guess, season)}
                seasonMode={g.seasonMode}
                onGiveUp={room.giveUp}
                words={FRAME_WORDS}
              />
            )}

            {!revealed && !race && (
              <OnlineSimultaneousRound
                players={room.activePlayers}
                questions={suggestions}
                question={question}
                game={g}
                myPlayerId={room.myPlayerId}
                iHaveAnswered={room.iHaveAnswered}
                iAmOut={room.iAmOut}
                lives={lastManStanding ? g.lives : null}
                eliminated={g.eliminated}
                clipStarted={uncovered}
                onSubmit={(text, season) => room.submitAnswer(question, text, season)}
                seasonMode={g.seasonMode}
                // The host's alone, as AniTune's: it charges nobody a life.
                onReveal={room.isHost ? room.revealNow : null}
                words={FRAME_WORDS}
              />
            )}

            {revealed && (
              <QuestionReveal
                question={question}
                details={<FrameDetails question={question} />}
                mode={g.mode}
                players={room.players}
                answers={g.answers}
                windowMs={g.windowMs}
                lives={lastManStanding ? g.lives : null}
                lostIds={lostOn(g, g.index)}
                eliminated={g.eliminated}
                multiplier={songMultiplier(g)}
                myId={room.myPlayerId}
                onNext={room.advance}
                nextLabel={isLast ? 'See results →' : 'Next frame →'}
              />
            )}
          </FrameLayout>
        </Screen>
      </>
    );
  }

  if (room.view === 'results' && room.game) {
    return shell(
      <AniFrameResults
        players={room.seatedPlayers}
        scores={room.game.scores}
        mode={room.game.mode}
        lives={room.game.lives}
        eliminated={room.game.eliminated}
        eliminatedAt={room.game.eliminatedAt}
        round={room.round ?? []}
        playedCount={(room.game.index ?? 0) + 1}
        log={room.game.log ?? []}
        windowMs={room.game.guessMs ?? null}
        departedIds={room.departedIds}
        roundSize={room.round?.length ?? Object.keys(room.game.scores).length}
        onPlayAgain={room.isHost ? room.returnToLobby : null}
      />,
      // The final results: the host may take the table on to another game.
      { nextGame: true },
    );
  }

  return shell(<WaitingScreen title="Loading…" />);
}
