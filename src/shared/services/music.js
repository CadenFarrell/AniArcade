// The background-music engine. Imported on the first gesture by musicState.js,
// which holds what the music SHOULD be doing; this file only makes it so.
//
// ONE <audio> element, streaming the tracks in public/music/ in a shuffled
// loop, routed through a gain node on sound.js's AudioContext:
//
// - **A gain node, not `audio.volume`.** iOS ignores `volume` on a media
//   element (it is read-only there), so the slider and the duck would do
//   nothing on an iPhone. The files are same-origin, so routing the element
//   into Web Audio needs no CORS — unlike AniTune's clips, which cannot be.
// - **Streamed, never fetched into memory**, and never precached by the
//   service worker (precache.js skips music/): a track is megabytes, and a
//   visitor who mutes the music should not pay for it. firebase.json serves
//   the folder as immutable for a year, so each phone downloads each track
//   once and every later loop plays from its HTTP cache. That is the
//   bandwidth story against Spark Hosting's daily allowance.
// - **Every failure is silence**, like the sounds: a refused play() waits for
//   the next tap (musicState's gesture listener calls kick), a track that
//   will not load is skipped, a browser with no Web Audio never gets here.
//
// The level is volume² (a slider that feels even), times DUCKED under a round,
// times zero while held (an AniTune clip), muted, switched off or the tab is
// hidden. Silence lasting past the fade PAUSES the element, so a held or
// muted track neither plays on unheard nor keeps downloading.
import { audioContext, isSoundMuted, onMuteChange } from './sound';
import {
  DUCKED, inRound, isMusicHeld, musicPrefs, subscribeMusic,
} from './musicState';
import { MUSIC } from '../ui/credits';

// The loudest the music gets at full volume. The interface sounds sit at
// 0.35–0.65 on the same destination; music under them, never over.
const MAX_GAIN = 0.55;
const FADE = 0.35; // setTargetAtTime's time constant, in seconds
const PAUSE_AFTER_MS = 1500; // silent this long, the element pauses

let el = null;
let gain = null;
let order = [];
let at = 0;
let pauseTimer = null;
let failures = 0;
let started = false;

function shuffled(n) {
  const list = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function level() {
  const { on, volume } = musicPrefs();
  if (!on || isSoundMuted() || isMusicHeld()) return 0;
  if (typeof document !== 'undefined' && document.hidden) return 0;
  return MAX_GAIN * volume * volume * (inRound() ? DUCKED : 1);
}

function load(index) {
  at = index;
  el.src = MUSIC[order[at]].src;
  el.load();
}

function next() {
  if (at + 1 >= order.length) {
    // A fresh shuffle for the next pass, never opening on the track just heard.
    const last = order[at];
    order = shuffled(MUSIC.length);
    if (order.length > 1 && order[0] === last) order.push(order.shift());
    load(0);
  } else {
    load(at + 1);
  }
  // load() stops the element; an element that has played once may play again
  // without a gesture, so the loop carries on by itself.
  if (level() > 0) tryPlay();
}

function tryPlay() {
  const ctx = gain?.context;
  if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
  const p = el.play();
  if (p?.catch) p.catch(() => { /* refused: the next gesture kicks it */ });
}

function update() {
  if (!el) return;
  const target = level();
  if (gain) {
    const ctx = gain.context;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(target, ctx.currentTime, FADE);
  } else {
    el.volume = Math.min(1, target / MAX_GAIN);
  }
  clearTimeout(pauseTimer);
  if (target > 0) {
    if (el.paused) tryPlay();
  } else if (!el.paused) {
    pauseTimer = setTimeout(() => { if (level() === 0) el.pause(); }, PAUSE_AFTER_MS);
  }
}

/** Build the element and start the loop. Called once, inside a gesture's wake. */
export function startMusic() {
  if (started || !MUSIC.length || typeof Audio === 'undefined') return;
  started = true;
  el = new Audio();
  el.preload = 'auto';
  const ctx = audioContext();
  if (ctx) {
    try {
      const source = ctx.createMediaElementSource(el);
      gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(ctx.destination);
    } catch {
      // No routing (a very old browser): fall back to the element's own volume.
      gain = null;
    }
  }
  el.addEventListener('ended', next);
  el.addEventListener('playing', () => { failures = 0; });
  el.addEventListener('error', () => {
    // A missing or undecodable track: skip it, but never spin through a list
    // that is entirely broken (offline on a phone that has none cached).
    failures += 1;
    if (failures < MUSIC.length) next();
  });
  subscribeMusic(update);
  onMuteChange(update);
  document.addEventListener('visibilitychange', update);

  order = shuffled(MUSIC.length);
  load(0);
  update();
}

/** Every later gesture: a chance to start a play() the browser refused. */
export function kick() {
  if (!el) return;
  if (level() > 0 && el.paused) tryPlay();
  else if (gain?.context.state === 'suspended') gain.context.resume().catch(() => {});
}
