import { useEffect, useRef, useState } from 'react';
import { Button, Icon } from '../../../shared/ui';
import ClipDeck from './ClipDeck';
import { MAX_LOAD_ATTEMPTS } from './ClipPlayer';
import { watchForStall } from './stallWatch';
import { songLevel, subscribeSettings } from '../../../shared/services/settings';

// The online clip player. Where ClipPlayer just plays a song on its one device,
// this coordinates every device onto the SAME moment at the SAME instant, which
// is what makes the buzz race fair:
//
//   1. Ready gate — browsers refuse to start audio without a user gesture, so a
//      player taps "ready". The tap unlocks the element (a muted play/pause
//      primes it for later programmatic playback) and reports readiness upward.
//      The element is the game's one shared <audio> (hooks/usePrimedAudio), so
//      that tap happens ONCE: on every later song a primed phone reports ready
//      by itself as soon as the clip has buffered. A phone whose later play() is
//      refused anyway goes back to asking (markPrimed(false)).
//   2. Shared seek — every device seeks to clipFraction × the playable range, so
//      they hear the identical musical moment.
//   3. Scheduled start — once the room stamps clipStartAt (a server-time ms), each
//      device schedules play at that instant, corrected by serverOffset. A short
//      countdown fills the lead time.
//
// READY MEANS BUFFERED, not "knows how long the song is": a phone that said ready
// on the metadata alone could still be downloading at the shared start, and then
// played late. A silent play() is what fills the buffer (the ready tap needs one
// anyway to unlock the element, and iOS downloads nothing until it is asked to
// play). BUFFER_CAP_MS bounds it, so a slow phone cannot hold the room.
//
// A PHONE THAT STARTS LATE JOINS WHERE THE ROOM IS, never at the top: two phones
// on one table a second apart are an echo. `playedMs` says how much of the clip
// the room has had. It is checked at the start and after a buzz's pause, once
// each, because every seek may have to buffer again.
//
// A PHONE THAT CANNOT LOAD THE CLIP STILL REPORTS READY. The room starts once
// every active phone is ready, so a phone stuck in 'error' used to hold every
// other phone on "Waiting for everyone…" for good — and in everyone-guesses,
// where nothing else ends a song, nobody could get past it. Now it says ready on
// failing, the rest of the room hears the song, and that player answers from
// what the others are hearing.
//
// A PHONE THAT GOES QUIET LOADS THE SONG AGAIN (stallWatch.js) and joins where the
// room is. What it cannot see is a phone that is playing and silent, so "Can't hear
// it?" does the same by hand, from a tap, which also unlocks a blocked element.
//
// Like ClipPlayer, the music runs the whole window and on until the reveal;
// `windowSeconds` only fills the bar and fires onWindowEnded. The CDN quirks
// (503 stalls with no error event, no CORS) are handled the same way.
const STALL_TIMEOUT_MS = 9000;
const PROGRESS_STEP = 0.05;
// How long a phone may keep the room waiting on its download.
const BUFFER_CAP_MS = 5000;
// HTMLMediaElement.HAVE_FUTURE_DATA: enough to start playing now.
const CAN_PLAY = 3;
// Closer to the room than this is left alone: the seek would be heard, and the gap is not.
const DRIFT_SECONDS = 0.3;

// "Gavin" / "Gavin and Sam" / "Gavin, Sam and Liv".
function nameList(names) {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export default function SyncedClipPlayer({
  src,
  windowSeconds = 20,
  // Mid-range, matching ClipPlayer's own default — only ever used by a question
  // that somehow arrived without a fraction.
  clipFraction = 0.45,
  playbackRate = 1,
  clipStartAt = null,
  serverOffset = 0,
  paused = false,
  revealed = false,
  shared = null,
  // Names of the players the room is still waiting on to be ready.
  waitingOn = [],
  // How much of the clip the room has already had, in ms (rules.promptPlayedMs),
  // or null when nobody can say.
  playedMs = null,
  onReady,
  onStarted,
  onWindowEnded,
  onUnplayable,
  onProgress,
}) {
  const audioRef = useRef(null);
  const offsetRef = useRef(0);
  const tickRef = useRef(null);
  const startTimerRef = useRef(null);
  const windowEndedRef = useRef(false);
  const reportedRef = useRef(-1);
  // 'loading' | 'gate' | 'armed' | 'playing' | 'done' | 'blocked' | 'error'
  const [state, setState] = useState('loading');
  const [elapsed, setElapsed] = useState(0);
  const [countdown, setCountdown] = useState(0);
  const [attempt, setAttempt] = useState(1);
  // This phone has told the room it is ready.
  const [told, setTold] = useState(false);
  // The clip this element is on now. The element outlives the song, so a play()
  // that settles late checks this before touching it.
  const loadRef = useRef(null);
  const primingRef = useRef(null);
  const wasPausedRef = useRef(false);
  // Loads this clip again and goes straight back into the song (set per clip).
  const rejoinRef = useRef(null);

  // Effects below are armed once per clip, so they'd capture stale callbacks.
  const readyRef = useRef(onReady); readyRef.current = onReady;
  const startedRef = useRef(onStarted); startedRef.current = onStarted;
  const endedRef = useRef(onWindowEnded); endedRef.current = onWindowEnded;
  const unplayableRef = useRef(onUnplayable); unplayableRef.current = onUnplayable;
  const progressRef = useRef(onProgress); progressRef.current = onProgress;
  const playedRef = useRef(playedMs); playedRef.current = playedMs;
  // Whether this phone should be making sound right now, for the stall watch.
  const shouldSoundRef = useRef(null);
  shouldSoundRef.current = () => (state === 'armed' || state === 'playing') && !paused && !revealed
    && clipStartAt != null && Date.now() + serverOffset >= clipStartAt;

  // Tells the room, once per clip.
  function sayReady(load) {
    if (loadRef.current !== load || load.told) return;
    load.told = true;
    clearTimeout(load.capTimer);
    setTold(true);
    readyRef.current?.();
  }

  // A silent play, stopped as soon as it sounds: it unlocks the element (from a
  // tap) and fills the buffer where the clip starts. Ready follows it, or the cap.
  function primeThenReady(load) {
    const audio = audioRef.current;
    // Read before the play, and synchronous when there is nothing to wait for.
    const buffered = !audio.seeking && audio.readyState >= CAN_PLAY;
    audio.muted = true;
    const priming = audio.play()
      .then(() => {
        if (loadRef.current !== load) return;
        audio.pause();
        audio.muted = false;
        audio.currentTime = offsetRef.current;
        shared?.markPrimed(true);
      })
      .catch(() => { if (loadRef.current === load) audio.muted = false; })
      .then(() => {
        if (primingRef.current === priming) primingRef.current = null;
        sayReady(load);
      });
    primingRef.current = priming;
    if (buffered) sayReady(load);
    else load.capTimer = setTimeout(() => sayReady(load), BUFFER_CAP_MS);
  }

  // Load + seek. Mirrors ClipPlayer's stall-retry handling for the flaky CDN.
  // The gear's "AniTune song volume", on a song already playing.
  useEffect(() => subscribeSettings(() => { if (audioRef.current) audioRef.current.volume = songLevel(); }), []);

  useEffect(() => {
    const ownElement = !shared?.element;
    const audio = shared?.element ?? new Audio();
    if (ownElement) audio.preload = 'auto';
    audio.pause();
    audio.muted = false;
    audio.volume = songLevel();
    audio.src = src;
    audioRef.current = audio;
    windowEndedRef.current = false;
    reportedRef.current = -1;
    wasPausedRef.current = false;
    primingRef.current = null;
    loadRef.current = { told: false, capTimer: null };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follows the <audio> just given a new src
    setTold(false);
    setState('loading');
    setElapsed(0);
    setAttempt(1);

    let cancelled = false;
    let tries = 1;
    let stallTimer = null;
    // Never the same URL twice, or a retry could be served the response that failed.
    let bust = 1;
    let rejoining = false;

    // Failing is still "ready" — see the note at the top.
    const fail = () => {
      clearInterval(tickRef.current);
      audio.pause();
      setState('error');
      unplayableRef.current?.();
      sayReady(loadRef.current);
    };

    const loadAgain = () => {
      bust += 1;
      setAttempt(tries);
      audio.src = `${src}${src.includes('?') ? '&' : '?'}r=${bust}`;
      audio.load();
      armStallTimer();
    };

    // A new load object, so a play() still hanging on the old download can neither
    // hold this one up nor touch it when it finally settles.
    const rejoin = () => {
      const { told, capTimer } = loadRef.current;
      clearTimeout(capTimer);
      clearInterval(tickRef.current);
      loadRef.current = { told, capTimer: null };
      primingRef.current = null;
      rejoining = true;
      audio.pause();
      audio.muted = false;
      audio.volume = songLevel();
      setState('loading');
      loadAgain();
    };
    rejoinRef.current = () => {
      tries = 1;
      rejoin();
      // Inside the tap, which is what unlocks the element; startPlayback plays it
      // properly once the song is back.
      audio.play()?.catch(() => {});
    };
    const stopWatching = watchForStall(audio, () => shouldSoundRef.current(), () => {
      if (tries >= MAX_LOAD_ATTEMPTS) { fail(); return; }
      tries += 1;
      rejoin();
    });

    const armStallTimer = () => {
      clearTimeout(stallTimer);
      stallTimer = setTimeout(() => {
        if (cancelled || audio.readyState > 0) return;
        if (tries < MAX_LOAD_ATTEMPTS) {
          tries += 1;
          loadAgain();
        } else {
          fail();
        }
      }, STALL_TIMEOUT_MS);
    };

    const onLoaded = () => {
      if (cancelled) return;
      clearTimeout(stallTimer);
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      const latest = Math.max(0, duration - windowSeconds - 2);
      // Shared fraction, not Math.random(), so every device lands on the same spot.
      offsetRef.current = Math.min(latest, clipFraction * latest);
      audio.currentTime = offsetRef.current;
      if (rejoining) {
        rejoining = false;
        sayReady(loadRef.current);
        startPlayback();
        return;
      }
      // Already unlocked by an earlier song's tap: no gate, just buffer.
      if (shared?.primed) {
        setState('armed');
        primeThenReady(loadRef.current);
      } else {
        setState('gate');
      }
    };

    const onError = () => {
      if (cancelled) return;
      clearTimeout(stallTimer);
      fail();
    };

    const onEnded = () => {
      if (cancelled) return;
      clearInterval(tickRef.current);
      setState('done');
      if (!windowEndedRef.current) { windowEndedRef.current = true; endedRef.current?.(); }
    };

    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('error', onError);
    audio.addEventListener('ended', onEnded);
    audio.load();
    armStallTimer();

    return () => {
      cancelled = true;
      clearTimeout(loadRef.current.capTimer);
      loadRef.current = null;
      rejoinRef.current = null;
      stopWatching();
      clearTimeout(stallTimer);
      clearInterval(tickRef.current);
      clearTimeout(startTimerRef.current);
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('ended', onEnded);
      audio.pause();
      if (ownElement) { audio.removeAttribute('src'); try { audio.load(); } catch { /* jsdom */ } }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, windowSeconds, clipFraction]);

  // Every device applies the same rate, so a shared start instant still means a
  // shared musical position all the way through the clip.
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = playbackRate;
  }, [playbackRate, state]);

  // The Ready tap: a real user gesture, so prime the element for the later,
  // gesture-less programmatic play() and report readiness to the room.
  const handleReady = () => {
    if (!audioRef.current || !loadRef.current) return;
    setState('armed');
    primeThenReady(loadRef.current);
  };

  // Moves to where the room is in the clip, if that is known and this phone is
  // more than a moment away from it.
  function joinRoom(audio) {
    const played = playedRef.current?.();
    if (played == null) return;
    const end = Number.isFinite(audio.duration) ? audio.duration - 0.5 : Infinity;
    const target = Math.min(end, offsetRef.current + (played / 1000) * (audio.playbackRate || 1));
    if (Math.abs(target - audio.currentTime) > DRIFT_SECONDS) audio.currentTime = target;
  }

  // `live` starts where the room is; a replay starts at the top.
  function startPlayback({ live = true } = {}) {
    const load = loadRef.current;
    if (!audioRef.current || !load) return;
    // A tap after the shared start: the silent play is still running, and its
    // own pause() would land on top of this one and stop the song.
    if (primingRef.current) {
      primingRef.current.then(() => { if (loadRef.current === load) startPlayback({ live }); });
      return;
    }
    const audio = audioRef.current;
    clearInterval(tickRef.current);
    audio.currentTime = offsetRef.current;
    audio.volume = songLevel();
    // The bar and the hints count from the clip's own start, so a phone that
    // joins partway through shows the same place in it as everyone else.
    const startedAt = offsetRef.current;
    if (live) joinRoom(audio);
    setElapsed(0);

    audio.play()
      .then(() => {
        if (loadRef.current !== load) return;
        shared?.markPrimed(true);
        // Again, for a play() that had to wait for the download.
        if (live) joinRoom(audio);
        setState('playing');
        startedRef.current?.();
      })
      // The unlock did not take (or never happened) — offer a button, and ask
      // for the tap again on the next song.
      .catch(() => {
        if (loadRef.current !== load) return;
        shared?.markPrimed(false);
        setState('blocked');
      });

    tickRef.current = setInterval(() => {
      if (!audioRef.current) return;
      const played = audioRef.current.currentTime - startedAt;
      setElapsed(played);
      const heard = windowSeconds > 0 ? Math.min(1, played / windowSeconds) : 1;
      const step = Math.floor(heard / PROGRESS_STEP) * PROGRESS_STEP;
      if (step !== reportedRef.current) { reportedRef.current = step; progressRef.current?.(step); }
      if (played >= windowSeconds && !windowEndedRef.current) {
        windowEndedRef.current = true;
        endedRef.current?.();
      }
    }, 100);
  }

  // Schedule playback at the shared instant, once armed and the room has stamped
  // clipStartAt. Runs a 3-2-1 countdown over the lead time.
  useEffect(() => {
    if (state !== 'armed' || clipStartAt == null) return;
    const delay = clipStartAt - (Date.now() + serverOffset);
    if (delay <= 0) { startPlayback(); return; }

    // eslint-disable-next-line react-hooks/set-state-in-effect -- the countdown's first number, before the interval's first tick
    setCountdown(Math.ceil(delay / 1000));
    const tick = setInterval(() => {
      const left = clipStartAt - (Date.now() + serverOffset);
      setCountdown(Math.max(0, Math.ceil(left / 1000)));
    }, 200);
    startTimerRef.current = setTimeout(() => { clearInterval(tick); startPlayback(); }, delay);
    return () => { clearInterval(tick); clearTimeout(startTimerRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, clipStartAt, serverOffset]);

  // Race pauses the clip for everyone while a buzzed player answers, then resumes
  // it in place — progress is measured off currentTime, which simply stops
  // advancing while paused. Nothing pauses it once the answer is out.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || state !== 'playing') return;
    if (paused && !revealed) {
      audio.pause();
      wasPausedRef.current = true;
      return;
    }
    // Phones hear of a buzz at different moments, so they stopped at slightly
    // different places.
    if (wasPausedRef.current && !revealed) joinRoom(audio);
    wasPausedRef.current = false;
    const load = loadRef.current;
    audio.play().catch((err) => {
      // Refused outright: offer the button. Any other rejection is this play() being
      // overtaken by a pause or a new load, which is not a phone in trouble.
      if (loadRef.current !== load || err?.name !== 'NotAllowedError') return;
      shared?.markPrimed(false);
      setState('blocked');
    });
  }, [paused, revealed, state, shared]);

  function replay() {
    const audio = audioRef.current;
    if (!audio) return;
    // "Play clip" on a phone that refused to start is a late start, not a replay.
    startPlayback({ live: state === 'blocked' });
  }

  const pct = Math.min(100, (elapsed / Math.max(windowSeconds, 1)) * 100);

  return (
    <ClipDeck pct={revealed ? 100 : pct} playing={state === 'playing'}>

      {state === 'loading' && (
        <p className="py-2 text-lg">
          Loading clip…{attempt > 1 ? ` (try ${attempt} of ${MAX_LOAD_ATTEMPTS})` : ''}
        </p>
      )}

      {state === 'error' && (
        <>
          <p className="py-2 text-lg">
            <Icon name="warning" /> Your device couldn’t load the song. You can still guess.
          </p>
          {clipStartAt != null && !revealed && (
            <Button variant="secondary" size="sm" onClick={() => rejoinRef.current?.()}>Try the song again</Button>
          )}
        </>
      )}

      {state === 'gate' && (
        // Secondary (paper) rather than primary: an ink button on the ink deck
        // would be an outline in the dark.
        <Button variant="secondary" size="lg" fullWidth onClick={handleReady}>
          Tap when ready
        </Button>
      )}

      {state === 'armed' && (
        <p className="py-2 text-lg">
          {!told
            ? 'Loading clip…'
            : clipStartAt == null
            ? (waitingOn.length ? `Waiting on ${nameList(waitingOn)}…` : 'Waiting for everyone…')
            : `Get ready… ${countdown > 0 ? countdown : ''}`}
        </p>
      )}

      {state === 'playing' && !revealed && (
        <>
          <p className="py-2 font-display text-lg font-bold">Listen…</p>
          {!paused && (
            <Button variant="secondary" size="sm" onClick={() => rejoinRef.current?.()}>Can’t hear it?</Button>
          )}
        </>
      )}

      {state === 'blocked' && (
        <Button variant="neutral" size="lg" fullWidth onClick={replay}>
          Play clip
        </Button>
      )}

      {/* Revealed too: the song ran out before the answer did, and the room
          wants to hear it again with the title in front of them. */}
      {state === 'done' && (
        <Button variant="neutral" size="lg" fullWidth onClick={replay}>
          Replay clip
        </Button>
      )}
    </ClipDeck>
  );
}
