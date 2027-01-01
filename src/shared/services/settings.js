// What the top bar's gear sets, beyond mute (soundContext.js), music (musicState.js)
// and character names (nameStyle.js), which were here first and keep their own keys.
// Settled with Caden 2027-01-01.
//
// One small store with a subscribe, musicState.js's shape, because its readers are
// mostly not components: the sound engine, the clip players, motion.js and the
// friends service. It belongs to the DEVICE, so it is never in the Google save: a
// phone can be quiet with large text while the computer is loud.
//
//   effects, song  0 to 1, the sliders. Squared on the way out, which is what makes
//                  a slider feel even; 1 is the level everything was mixed at.
//   buzz           vibrate when an online game reaches you
//   animations     false keeps everything still, as the system's own setting does
//   text           a key of TEXT_SIZES
//   offline        friends see "Offline", and their invites stay hidden
import { storage } from './storage';

export const SETTINGS_KEY = 'aniarcade_settings';
export const DEFAULT_SETTINGS = { effects: 1, song: 1, buzz: false, animations: true, text: 'normal', offline: false };
// What index.css multiplies the root font size by.
export const TEXT_SIZES = { normal: 1, large: 1.125, larger: 1.25 };

const level = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1);

export function normalizeSettings(raw) {
  const v = raw && typeof raw === 'object' ? raw : {};
  return {
    effects: level(v.effects),
    song: level(v.song),
    buzz: v.buzz === true,
    animations: v.animations !== false,
    text: Object.hasOwn(TEXT_SIZES, v.text) ? v.text : DEFAULT_SETTINGS.text,
    offline: v.offline === true,
  };
}

let current = null; // read on first use, so a test's storage stub is in place
const listeners = new Set();

export const settings = () => (current ??= normalizeSettings(storage.getItem(SETTINGS_KEY)));

export function subscribeSettings(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function changed(next) {
  current = next;
  applySettings();
  for (const fn of listeners) fn();
}

export function setSettings(patch) {
  const next = normalizeSettings({ ...settings(), ...patch });
  storage.setItem(SETTINGS_KEY, next);
  changed(next);
}

/** Puts the two the stylesheet reads on the page. main.jsx calls it before the first render, so nothing jumps. */
export function applySettings() {
  if (typeof document === 'undefined') return;
  const { animations, text } = settings();
  const root = document.documentElement;
  root.toggleAttribute('data-still', !animations);
  if (text === 'normal') root.style.removeProperty('--text-size');
  else root.style.setProperty('--text-size', TEXT_SIZES[text]);
}

/** Another tab changed one. They share a status with friends, so "Appear offline" must reach every tab. */
export function followOtherTabs() {
  window.addEventListener('storage', (e) => {
    // A null key is storage being cleared.
    if (e.key === SETTINGS_KEY || e.key === null) changed(normalizeSettings(storage.getItem(SETTINGS_KEY)));
  });
}

export const effectsLevel = () => settings().effects ** 2;
export const songLevel = () => settings().song ** 2;

/** Whether this is something you hold: a desktop browser can have `vibrate` with nothing to shake. */
export const canBuzz = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
  && Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);

/** "Your turn", felt. Not tied to mute: a silent phone is who it is for. */
export function buzzForTurn() {
  if (!settings().buzz) return;
  // Refused before the page's first tap, which is as good as off.
  try { navigator.vibrate?.([120, 60, 120]); } catch { /* as above */ }
}

/** iPhones and iPads ignore a page that sets a song's volume, and leave it at 1. */
export function songVolumeWorks() {
  if (typeof Audio === 'undefined') return false;
  const probe = new Audio();
  probe.volume = 0.5;
  return probe.volume === 0.5;
}
