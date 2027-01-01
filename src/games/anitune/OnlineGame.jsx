import { useEffect, useMemo, useRef, useState } from 'react';
import { useAniTuneRoom } from './hooks/useAniTuneRoom';
import { isRace, hasLives, isEliminated, livePlayerIds, lostOn } from './rules';
import RoomSetup from '../../shared/components/RoomSetup';
import RoundSplit from '../../shared/components/RoundSplit';
import descriptor from './index';
import { countShows } from '../../shared/utils/profileStats';
import { formatPoints } from '../../shared/utils/deadline';
import OnlineLobby from './components/OnlineLobby';
import SyncedClipPlayer from './components/SyncedClipPlayer';
import StartWithout from './components/StartWithout';
import OnlineRaceRound from '../../shared/showGuess/OnlineRaceRound';
import OnlineSimultaneousRound from '../../shared/showGuess/OnlineSimultaneousRound';
import QuestionReveal from '../../shared/showGuess/QuestionReveal';
import SongDetails from './components/SongDetails';
import AniTuneResults from './components/AniTuneResults';
import WaitingScreen from '../../shared/components/WaitingScreen';
import RoomShell from '../../shared/components/RoomShell';
import { Backdrop, Badge, GhostButton, HubButton, Icon, Screen, TimerBar } from '../../shared/ui';
import Lives from '../../shared/showGuess/Lives';
import { useSoundCue } from '../../shared/hooks/useSoundCue';
import PlayerRow from '../../shared/components/PlayerRow';
import RoundHeader from '../../shared/components/RoundHeader';
import SongHints from './components/SongHints';
import { promptPlayedMs, songMultiplier } from './rules';
import { usePrimedAudio } from './hooks/usePrimedAudio';
import { listSuggestionPool } from '../../shared/showGuess/titleMatch';
import { isPopularPool, popularSuggestions } from '../../shared/showGuess/popularPool';
import { useStillsIndex } from '../../shared/hooks/useStillsIndex';

// The online view-router — the Firebase-backed counterpart to AniTuneRound's local
// orchestration. Modelled on src/games/aniguess/OnlineGame.jsx: a shell() wraps
// every in-room screen with the room code, a way out, and the sync-error banner,
// and room.view picks the screen. The AniTune-specific parts are the synchronized
// clip (the readiness → clipStartAt handshake below) and the two per-device modes.
export default function OnlineGame({ onBack, onExit }) {
  const room = useAniTuneRoom();

  // Local playback flags for the current question; reset when the question (or
  // the whole round) changes. clipStarted enables buzzing/guessing; clipDone
  // reveals the "nobody got it" escape.
  const [clipStarted, setClipStarted] = useState(false);
  const [clipDone, setClipDone] = useState(false);
  // This phone could not load the clip at all. It still told the room it was
  // ready (SyncedClipPlayer), so the song starts for everyone else, and this
  // player answers from the room's speakers once the shared start has passed.
  const [clipFailed, setClipFailed] = useState(false);
  // How much of the window this phone has heard, for the hints.
  const [heard, setHeard] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new question starts the clip's flags over
    setClipStarted(false);
    setClipDone(false);
    setClipFailed(false);
    setHeard(0);
  }, [room.game?.index, room.view]);

  // A phone with no clip has no window of its own to run out, so it takes the
  // room's: the shared start plus the window, in server time. Same moment the
  // phones that can hear it reach the end of theirs.
  const failedClipStartAt = clipFailed ? room.game?.clipStartAt ?? null : null;
  const failedWindowMs = (room.settings?.guessSeconds ?? 20) * 1000;
  useEffect(() => {
    if (failedClipStartAt == null) return undefined;
    const wait = failedClipStartAt + failedWindowMs - (Date.now() + room.serverOffset);
    const timer = setTimeout(() => setClipDone(true), Math.max(0, wait));
    return () => clearTimeout(timer);
  }, [failedClipStartAt, failedWindowMs, room.serverOffset]);

  // One <audio> for the whole game, so the ready tap is a once-per-game thing
  // (hooks/usePrimedAudio).
  const sharedAudio = usePrimedAudio();

  // What the guess box suggests: every show on the table's lists, with the
  // round's own songs first (they carry the AnimeThemes name as the alternate
  // line). It used to be only the round's ten dealt songs, which narrowed the
  // answer to one of ten — locally the box has always offered the whole pool.
  //
  // In the popular pool the lists say little about where the answer came from,
  // so every device loads the pack's index itself (a same-origin file, not
  // room data) and suggests every show in it, as AniFrame's rooms do.
  const popular = isPopularPool(room.settings);
  const index = useStillsIndex(popular);
  const suggestionPool = useMemo(
    () => (popular && index
      ? [...(room.round ?? []), ...popularSuggestions(room.players, index)]
      : listSuggestionPool(room.round ?? [], room.players)),
    [popular, index, room.round, room.players]
  );

  // Warm the next clip — metadata alone took ~2s in testing, which would
  // otherwise be dead air between questions. Delayed rather than immediate: the
  // CDN 503s under concurrent requests, and the clip playing right now must win
  // that race. AniTuneRound does the same locally; online it matters MORE, not
  // less, because every device pays the cold fetch and the room's ready gate
  // waits on the slowest one.
  const preloadRef = useRef(null);
  useEffect(() => {
    if (room.view !== 'round') return undefined;
    const next = room.round?.[(room.game?.index ?? -1) + 1];
    if (!next?.audioUrl) return undefined;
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
  }, [room.view, room.game?.index, room.round]);

  // Once every device has tapped "ready", one of them stamps the shared start
  // time (a transaction, so only the first stamp sticks). Ref-guarded to one
  // write per question per device.
  const clipStartWriterRef = useRef(null);
  useEffect(() => {
    if (room.view !== 'round') return;
    const g = room.game;
    if (!g || g.phase !== 'listening' || g.clipStartAt != null || !room.allReady) return;
    if (clipStartWriterRef.current === g.index) return;
    clipStartWriterRef.current = g.index;
    room.setClipStart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.view, room.game, room.allReady]);

  // Race mode's two table events. Somebody else buzzing rings on every phone,
  // the way a quiz-show bell is heard by the whole studio — the buzzer's own
  // phone rang on the press already. Being locked out after a wrong answer is
  // a result of my own, so only my phone hears it.
  const g = room.view === 'round' ? room.game : null;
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
          tone="blue"
          stat={(p) => `${countShows(p)} shows`}
        />
      </>
    );
  }



  // Every in-room screen goes through RoomShell: the way out, the room code and
  // Leave in the top bar, and the connection banners.
  const shell = (children, opts) => <RoomShell room={room} onExit={onExit} matchCall={Boolean(room.view === 'round' && room.game && room.round)} seats={room.seatIds} {...opts}>{children}</RoomShell>;

  if (!room.view) {
    return shell(<WaitingScreen title="Loading room…" />);
  }

  if (room.view === 'lobby') {
    return shell(<OnlineLobby room={room} />, { codeInPage: true });
  }

  if (room.view === 'preparing') {
    const p = room.prepProgress;
    return shell(
      <>
        <Backdrop />
        <Screen center className="text-center">
          <div className="mb-5 text-7xl text-pop-blue"><Icon name="headphones" /></div>
          <h2 className="mb-3 font-display text-3xl font-extrabold text-fg-strong">
            {room.isPreparing ? 'Finding songs…' : 'Host is finding songs…'}
          </h2>
          {room.isPreparing && p ? (
            <div className="mx-auto w-full max-w-sm">
              <p className="mb-2 text-base text-fg-body">
                {p.phase === 'resolving' ? 'Matching shows…' : 'Loading songs…'} {p.done}/{p.total}
              </p>
              <div className="h-4 w-full overflow-hidden rounded-pop-sm border border-ink bg-surface-2">
                <div
                  className="h-full bg-pop-blue transition-[width]"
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

  if (room.view === 'round' && room.game && room.round) {
    const { game, round } = room;
    const question = round[game.index];
    if (!question) return shell(<WaitingScreen title="Loading clip…" />);

    const revealed = game.phase === 'revealed';
    const race = isRace(game.mode);
    const lastManStanding = hasLives(game.mode);
    // Lives can end a round before its questions run out, so "is this the last
    // clip" is not just an index comparison: one survivor means it is.
    const survivors = livePlayerIds(game, room.activeIds);
    const isLast = game.index + 1 >= round.length
      || (lastManStanding && room.players.length > 1 && survivors.length <= 1);
    // The clip plays the whole guessing window (ClipPlayer's note); untimed, the
    // same number is how long before "Nobody got it" is offered.
    const windowSeconds = room.settings?.guessSeconds ?? 20;
    // Answering opens when this phone's clip does — or, on a phone that could
    // not load it, when the room's shared start has passed.
    const canAnswer = clipStarted || (clipFailed && game.clipStartAt != null);
    // Who the ready gate is still waiting on, never this phone itself (it only
    // shows the line once it is ready, and its own write may still be landing).
    const waitingOn = room.activePlayers
      .filter((p) => p.id !== room.myPlayerId && !game.ready?.[p.id])
      .map((p) => p.name);
    const ranked = [...room.players].sort(
      (a, b) => (game.scores[b.id] || 0) - (game.scores[a.id] || 0)
    );

    return shell(
      <>
        <Backdrop />
        <Screen width="split">
          <RoundSplit
            left={(
              <>
                {/* The live leaderboard as the row of faces. The buzzer is framed under
                    NOW; departed players keep their frozen score with their face
                    dimmed, so the room can still see how the match stood when they
                    went, and so do players Lives has knocked out. */}
                <PlayerRow
                  players={ranked}
                  activeId={game.buzzedBy ?? null}
                  youId={room.myPlayerId}
                  label="Scores"
                  dimIds={ranked
                    .filter((p) => room.departedIds.includes(p.id) || (lastManStanding && isEliminated(game, p.id)))
                    .map((p) => p.id)}
                  score={(p) => formatPoints(game.scores[p.id] || 0)}
                  status={(p) => (room.departedIds.includes(p.id)
                    ? <span className="font-display text-[0.625rem] font-bold text-fg-helper">left</span>
                    : lastManStanding
                      ? <Lives count={isEliminated(game, p.id) ? 0 : game.lives?.[p.id]} className="text-pop-red" />
                      : null)}
                />

                <RoundHeader
                  title={race ? 'Buzz in' : lastManStanding ? 'Last one standing' : 'Everyone guesses'}
                  tag={`Song ${game.index + 1}/${round.length}`}
                  hint={songMultiplier(game) > 1 ? 'Final song: double points' : undefined}
                />

                <SyncedClipPlayer
                  key={question.id}
                  src={question.audioUrl}
                  windowSeconds={windowSeconds}
                  shared={sharedAudio}
                  waitingOn={waitingOn}
                  playedMs={() => promptPlayedMs(game, Date.now() + room.serverOffset)}
                  clipFraction={question.clipFraction ?? 0.45}
                  playbackRate={room.settings?.playbackRate ?? 1}
                  clipStartAt={game.clipStartAt}
                  serverOffset={room.serverOffset}
                  paused={game.phase === 'buzzed'}
                  revealed={revealed}
                  onReady={room.markReady}
                  onStarted={() => setClipStarted(true)}
                  onWindowEnded={() => setClipDone(true)}
                  // Not clipDone: on a phone that heard nothing, "Nobody got it" would
                  // let it end a song the rest of the room is still listening to. It
                  // gets the escape when everyone else does (the effect above).
                  onUnplayable={() => setClipFailed(true)}
                  onProgress={setHeard}
                />

                <StartWithout key={`without:${game.index}`} room={room} />

                {/* Driven by the room's shared deadlineAt, corrected per device, so
                    nobody's bar runs ahead of the clock their speed is scored on. The
                    window is opened by the hook when clipStartAt lands, not here. */}
                {!revealed && game.deadlineAt != null && (
                  <TimerBar
                    exact
                    className="mt-4"
                    secondsLeft={room.clock.secondsLeft}
                    fraction={room.clock.fraction}
                    label={game.phase === 'buzzed' ? 'Time to answer' : 'Time to guess'}
                  />
                )}

                {room.settings?.hints && !revealed && (
                  <SongHints question={question} players={room.players} fraction={heard} />
                )}
              </>
            )}
          >
            {!revealed && race && (
              <OnlineRaceRound
                players={room.activePlayers}
                questions={suggestionPool}
                question={question}
                game={game}
                myPlayerId={room.myPlayerId}
                isMyBuzz={room.isMyBuzz}
                clipStarted={canAnswer}
                clipDone={clipDone}
                onBuzz={room.buzz}
                onAnswer={(guess) => room.resolveBuzz(question, guess)}
                onGiveUp={room.giveUp}
              />
            )}

            {!revealed && !race && (
              <OnlineSimultaneousRound
                players={room.activePlayers}
                questions={suggestionPool}
                question={question}
                game={game}
                myPlayerId={room.myPlayerId}
                iHaveAnswered={room.iHaveAnswered}
                iAmOut={room.iAmOut}
                lives={lastManStanding ? game.lives : null}
                eliminated={game.eliminated}
                clipStarted={canAnswer}
                onSubmit={(text) => room.submitAnswer(question, text)}
                // The host's alone: it closes the song for everyone and, in Lives,
                // charges nobody a life (rules.revealNow), so in anyone's hands it
                // was a way to skip losing one.
                onReveal={room.isHost ? room.revealNow : null}
              />
            )}

            {revealed && (
              <QuestionReveal
                question={question}
                details={<SongDetails question={question} />}
                mode={game.mode}
                players={room.players}
                answers={game.answers}
                windowMs={game.windowMs}
                lives={lastManStanding ? game.lives : null}
                lostIds={lostOn(game, game.index)}
                eliminated={game.eliminated}
                multiplier={songMultiplier(game)}
                myId={room.myPlayerId}
                onNext={room.advance}
                nextLabel={isLast ? 'See results →' : 'Next song →'}
              />
            )}
          </RoundSplit>
        </Screen>
      </>
    );
  }

  if (room.view === 'results' && room.game) {
    return shell(
      <AniTuneResults
        players={room.seatedPlayers}
        scores={room.game.scores}
        mode={room.game.mode}
        lives={room.game.lives}
        eliminated={room.game.eliminated}
        eliminatedAt={room.game.eliminatedAt}
        round={room.round ?? []}
        // game.index is the last question the room actually reached, which in
        // Lives is short of the round it was dealt.
        playedCount={(room.game.index ?? 0) + 1}
        log={room.game.log ?? []}
        departedIds={room.departedIds}
        roundSize={room.round?.length ?? Object.keys(room.game.scores).length}
        // The host's call: it sends the whole room back to the lobby.
        onPlayAgain={room.isHost ? room.returnToLobby : null}
      />,
      // The final results: the host may take the table on to another game.
      { nextGame: true },
    );
  }

  return shell(<WaitingScreen title="Loading…" />);
}
