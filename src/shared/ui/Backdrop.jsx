import { useCoverGame } from '../context/coverGameContext';
import { accentVar } from './accents';
import { ART } from './credits';
import PosterWall from './PosterWall';

// The page behind every screen: a wall of covers from the player's own list
// (PosterWall), lit in the game's colour and fading to the canvas below it.
// Fixed behind the content, so it never scrolls and never repaints with it, and
// nothing in it moves: it costs one paint and there is nothing for
// prefers-reduced-motion to switch off.
//
// `bold` is for the screens between rounds — the cover, setup and lobby,
// results, the pause sheet — whose layouts pass it. The default is quiet, so a
// round (some forty call sites, and any new one) is readable without anybody
// remembering to ask. Quiet is BLURRED as well as dim, and that half is about
// play: a sharp wall of covers behind "name the anime" is a list of answers.
//
// Whose page it is is decided here, so no screen has to: an explicit `game`
// (anything with `id` and `accent`) wins; otherwise the game the hub has open
// (CoverGameContext); otherwise the arcade itself.
const ARCADE = { id: 'arcade', accent: 'violet' };

export default function Backdrop({ game = null, bold = false }) {
  const open = useCoverGame();
  const cover = game ?? open ?? ARCADE;
  return (
    <div
      aria-hidden="true"
      data-backdrop={bold ? 'bold' : 'quiet'}
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-canvas"
      style={{ '--glow': accentVar(cover.accent) }}
    >
      <div className={`absolute inset-x-0 top-0 overflow-hidden ${bold ? 'h-[62dvh]' : 'h-[70dvh]'}`}>
        <PosterWall seed={cover.id ?? 'arcade'} print={ART.shower} className={bold ? 'opacity-60' : QUIET} />
        <div className="glow absolute inset-0 opacity-50" />
        <div className="absolute inset-0 bg-linear-to-t from-canvas via-canvas/55 to-canvas/25" />
      </div>
    </div>
  );
}

// 0.22 is measured: see .claude/rules/styling-assets.md before turning it up.
const QUIET = 'opacity-[0.22] blur-md';
