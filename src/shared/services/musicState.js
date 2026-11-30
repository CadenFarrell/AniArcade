// Background music: what it should be doing, kept apart from the engine that
// does it (music.js), so the hub's startup bundle carries this small store and
// none of the playback code. The engine is imported on the first gesture.
//
// Everything here is plain module state with a subscribe, the shape sound.js
// uses for mute, because the inputs come from all over the app and none of
// them should re-render anything:
//
//   prefs     { on, volume } — the top bar's music switch and slider, kept
//             under MUSIC_KEY. On by default: the music is the point of
//             having it, and the switch is one tap away on every screen.
//   gameOpen  set by HubScreen. The hub (menu, record page, title) is calm.
//   calm      a mount count of the screens between rounds — a game's cover,
//             its setup or lobby, its results, the room screen — registered
//             through useCalmScreen in the four shared layouts every game is
//             built from, so no game file knows music exists. A game is "in
//             a round" exactly when it is open and none of them is mounted,
//             and the music dips under the round (DUCKED) rather than
//             stopping, since a round is where a table spends most of a night.
//   holds     how many sources want silence. AniTune's clip player is the one
//             today (usePrimedAudio): the clip IS the game, so the music gets
//             out of its way completely while one is sounding.
//
// The sound switch (MuteToggle) silences the music too; this switch silences
// only the music. The engine reads the mute through sound.js's onMuteChange.
import { useEffect } from 'react';
import { storage } from './storage';

export const MUSIC_KEY = 'aniarcade_music';
export const DEFAULT_MUSIC = { on: true, volume: 0.5 };
// How loud the music sits under a round, as a share of the chosen volume.
export const DUCKED = 0.4;

function readPrefs() {
  const raw = storage.getItem(MUSIC_KEY);
  const on = typeof raw?.on === 'boolean' ? raw.on : DEFAULT_MUSIC.on;
  const v = Number(raw?.volume);
  const volume = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : DEFAULT_MUSIC.volume;
  return { on, volume };
}

let prefs = null; // read on first use, so a test's storage stub is in place
let gameOpen = false;
let calm = 0;
let holds = 0;
const listeners = new Set();

function emit() {
  for (const fn of listeners) fn();
}

export function subscribeMusic(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function musicPrefs() {
  if (!prefs) prefs = readPrefs();
  return prefs;
}

export function setMusicPrefs(patch) {
  prefs = { ...musicPrefs(), ...patch };
  storage.setItem(MUSIC_KEY, prefs);
  emit();
}

/** Calm (menus, setup, results) or under a round — the engine's duck. */
export function inRound() {
  return gameOpen && calm === 0;
}

export function isMusicHeld() {
  return holds > 0;
}

export function setGameOpen(open) {
  if (gameOpen === Boolean(open)) return;
  gameOpen = Boolean(open);
  emit();
}

/**
 * A screen between rounds says so for as long as it is mounted. Counted, not a
 * flag, because a results screen can mount over a lobby's unmount in one
 * commit and the two must not cancel out wrongly.
 */
export function useCalmScreen() {
  useEffect(() => {
    calm += 1;
    emit();
    return () => {
      calm = Math.max(0, calm - 1);
      emit();
    };
  }, []);
}

/** Silence the music until the matching release (AniTune's clips). */
export function holdMusic() {
  holds += 1;
  if (holds === 1) emit();
}

export function releaseMusic() {
  if (holds === 0) return;
  holds -= 1;
  if (holds === 0) emit();
}

// --- starting the engine -----------------------------------------------------
//
// Nothing loads, fetches or plays before a gesture: a media element may not
// start without one, and a visitor who never taps should cost no bandwidth.
// The first pointerdown or key anywhere imports the engine; every later one
// gives it a chance to start a play() a browser refused (iOS refuses one that
// is not inside a gesture), which is the same fallback AniTune's clips use.
let engine = null;
let loading = null;

function onGesture() {
  if (engine) {
    engine.kick();
    return;
  }
  if (!loading) {
    loading = import('./music')
      .then((m) => {
        engine = m;
        m.startMusic();
      })
      .catch(() => {
        // A failed chunk (offline on a first visit) is silence; the next tap
        // tries again.
        loading = null;
      });
  }
}

/**
 * Called once from main.jsx. Where Web Audio is missing — jsdom, every test —
 * nothing is listened for and nothing is ever imported.
 */
export function installMusic({ supported }) {
  if (!supported || typeof window === 'undefined') return;
  window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
  window.addEventListener('keydown', onGesture, { capture: true });
}
