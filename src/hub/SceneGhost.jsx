import { useLayoutEffect, useRef } from 'react';
import { signStyle } from '../shared/ui/accents';
import { playCue, playSound } from '../shared/services/sound';
import { splitTitle } from '../shared/utils/splitTitle';
import Doorway from './Doorway';
import './SceneGhost.css';

// The tile you tapped, flying across the dark to become the game's sign, or the sign flying home
// to its tile. useWipe.js is the clock and the lights; this is the one lit thing in the room.
//
// It goes between the game's `[data-tile]` and `[data-cover]` (ModePicker's sign), starting on
// whichever is there as it mounts, before the swap, and landing on the other. The landing place
// exists only after the swap, so it is looked for when the lights come up (`lightsup` on the
// overlay), for a few frames. With nothing to land on (a slow download, a tile below the fold) it goes out where it is, and with
// nowhere to start (leaving mid-game) it lights up on the tile.
//
// Loaded on demand (onDemand.js), because the startup bundle has no room for it. Without it a
// change of scene is only the lights.
//
// Its sounds stand in for the click: the lights going off as it is tapped, then the whoosh as it
// flies (only if it does), or the one on the way home.
const LOOK_MS = 220;

const find = (sign, game) => document.querySelector(sign ? '[data-cover]' : `[data-tile="${game.id}"]`)?.getBoundingClientRect();
const boxOf = ({ left, top, width, height }) => (
  { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` }
);
const seen = (box) => box && box.width > 0 && box.bottom > 60 && box.top < window.innerHeight - 40;
// Where the picture sits in each: a square across a tile's top, the right-hand part of a sign.
const artOf = (box, sign) => (sign
  ? { left: box.width > 560 ? '66%' : '55%', width: box.width > 560 ? '34%' : '45%', height: '100%' }
  : { left: '0%', width: '100%', height: `${Math.min(100, (box.width / box.height) * 100)}%` });

// Press start's way in is here too, as the other thing a change of scene draws.
export default function SceneGhost(props) {
  if (props.scene.kind === 'enter') return <Doorway swapMs={props.swapMs} />;
  return <Ghost {...props} />;
}

function Ghost({ scene, swapMs, upMs }) {
  const ref = useRef(null);
  const art = useRef(null);
  const word = useRef(null);
  const { kind, game, character } = scene;
  const dark = useRef(false);

  useLayoutEffect(() => {
    const el = ref.current;
    // Once, though StrictMode runs this twice. playSound, since this can be a tab's first press.
    if (kind === 'open' && !dark.current) playSound('lights');
    dark.current = true;
    if (!el?.animate) return undefined;
    const opening = kind === 'open';
    const from = find(!opening, game);
    const start = seen(from) ? from : null;
    if (start) {
      Object.assign(el.style, boxOf(start));
      if (art.current) Object.assign(art.current.style, artOf(start, !opening));
      el.animate([{ opacity: opening ? 1 : 0 }, { opacity: 1 }], { duration: swapMs * 0.6, fill: 'forwards' });
      el.animate([{ transform: 'none' }, { transform: 'scale(1.07)' }], { duration: swapMs, easing: 'ease-out', fill: 'forwards' });
    }

    let frame;
    let lit = 0;
    const land = () => {
      const to = find(opening, game);
      if (!seen(to)) {
        if (performance.now() - lit < LOOK_MS) frame = requestAnimationFrame(land);
        else if (start) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
        return;
      }
      if (opening && start) playCue('whoosh');
      const left = upMs - (performance.now() - lit);
      const go = { duration: left * 0.75, easing: 'cubic-bezier(0.45, 0, 0.15, 1)', fill: 'forwards' };
      const begin = start ?? to;
      el.animate([{ ...boxOf(begin), transform: 'scale(1.07)' }, { ...boxOf(to), transform: 'none' }], go);
      // The tile's title is at its foot and the sign's is not, so it fades on the way out and in.
      word.current.animate([{ opacity: opening ? 1 : 0 }, { opacity: opening ? 0 : 1 }], { ...go, duration: left * 0.4 });
      art.current?.animate([artOf(begin, start ? !opening : opening), artOf(to, opening)], go);
      el.animate(
        start ? [{ opacity: 1 }, { opacity: 1, offset: 0.78 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }],
        { duration: left, fill: 'forwards' },
      );
    };
    const overlay = el.parentElement;
    const up = () => {
      lit = performance.now();
      if (!opening) playCue('home');
      land();
    };
    overlay.addEventListener('lightsup', up);
    return () => {
      overlay.removeEventListener('lightsup', up);
      cancelAnimationFrame(frame);
    };
  }, [kind, game, swapMs, upMs]);

  return (
    <div ref={ref} className="scene-ghost" style={signStyle(game.accent)}>
      {character?.imageUrl && <img ref={art} src={character.imageUrl} alt="" referrerPolicy="no-referrer" />}
      {/* Drawn by CSS, so the page never holds the title twice for a test or bot reading it mid-flight. */}
      <b ref={word} data-word={splitTitle(game.title).word} style={{ opacity: kind === 'open' ? 1 : 0 }} />
    </div>
  );
}
