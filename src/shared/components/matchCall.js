import { useCallback } from 'react';
import { useCoverGame } from '../context/coverGameContext';
import { playCue } from '../services/sound';
import { signStyle } from '../ui/accents';
import { prefersStill } from '../utils/motion';
import { splitTitle } from '../utils/splitTitle';
import './matchCall.css';

export const CALL_MS = 1000;
// When matchCall.css lands the second half of the name.
export const GO_MS = CALL_MS * 0.38;
let goTimer = null;

// The game's name across the screen as a match begins, like a title card, in the game's colour:
// "Ani" on the first note and the rest on the second. It said "Ready? Go!" until Caden pointed out
// (2027-01-01) that most games open on passing the device or a pick, with nothing to go at yet.
// Once a match: on Start and on Play again, never a resumed game, and online as the room leaves its lobby (RoomShell).
//
// Nothing waits for it and every press goes through it, so it is never called where a clock is
// already running on the first screen: AniTune and AniFrame count their own clip in, and AniDodge
// online and AniQuiz's timed list open on a live clock.
//
// An element on the page rather than a component: what starts a match is the setup screen, which
// is gone by the next frame, and the call has to outlive it.
export function callMatch({ title, accent } = {}) {
  if (prefersStill()) return;
  document.querySelector('.match-call')?.remove();
  const el = document.createElement('div');
  el.className = 'match-call';
  el.setAttribute('aria-hidden', 'true');
  Object.entries(signStyle(accent)).forEach(([k, v]) => el.style.setProperty(k, v));
  const { prefix, word: rest } = splitTitle(title);
  [prefix, rest].forEach((word) => {
    const span = document.createElement('span');
    // Drawn by the stylesheet, so the page's text never has it: the bots and a resumed game
    // both go by what a screen says.
    span.dataset.word = word;
    el.append(span);
  });
  document.body.append(el);
  setTimeout(() => el.remove(), CALL_MS);
  playCue('ready');
  clearTimeout(goTimer);
  goTimer = setTimeout(() => { if (!document.hidden) playCue('go'); }, GO_MS);
}

/** `callMatch` for the open game. */
export function useMatchCall() {
  const game = useCoverGame();
  return useCallback(() => callMatch(game ?? undefined), [game]);
}
