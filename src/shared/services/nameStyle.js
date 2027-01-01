import { cleanNameStyle } from '../utils/dubNames';
import { storage } from './storage';

// How this device reads characters' names (utils/dubNames.js): 'english' unless
// somebody picked 'japanese' under the gear (SettingsPanel.jsx). Not in PRESERVED_KEYS: a
// crash reset costs one tap.
const NAME_STYLE_KEY = 'aniarcade_name_style';

export const readNameStyle = () => cleanNameStyle(storage.getItem(NAME_STYLE_KEY));
export const writeNameStyle = (style) => storage.setItem(NAME_STYLE_KEY, cleanNameStyle(style));

/**
 * Downloads what a style needs before a name can be put into it: the Japanese
 * way's list of who is family-first. Nothing for the English way. Rejects when
 * the download fails, and a room must not go on without it: two devices would
 * seat one character under two names.
 */
export const loadNames = (style) => (
  cleanNameStyle(style) === 'japanese' ? import('../utils/familyFirst') : Promise.resolve()
);

// The style of the room this device is in, or null outside one. useRoomCore
// sets it. Module state rather than a prop, because the game hooks that need the
// fact pack are the ones that make the room, so they cannot be handed its style.
let roomStyle = null;
const listeners = new Set();
export function setRoomNameStyle(style) {
  const next = style == null ? null : cleanNameStyle(style);
  if (next === roomStyle) return;
  roomStyle = next;
  listeners.forEach((l) => l());
}
export function subscribeNameStyle(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The style names are read in here: the room's, or this device's own. */
export const currentNameStyle = () => roomStyle ?? readNameStyle();
