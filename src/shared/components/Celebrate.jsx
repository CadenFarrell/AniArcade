import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useCoverGame } from '../context/coverGameContext';
import { usePlayerPortrait } from '../context/tablePortraitsContext';
import { useStepCues } from '../hooks/useStepCues';
import { LAND_MS, TAKEOVER_MS, WIN_AT_MS, isArriving, jingleStarts } from '../services/moments';
import { signStyle } from '../ui/accents';
import { confettiOn } from '../utils/confetti';
import { prefersStill } from '../utils/motion';
import Portrait from './Portrait';
import './Celebrate.css';

export const CONFETTI_MS = 3800;
// When Celebrate.css brings the name down onto the face, for the sparks behind it.
const SLAM_MS = 540;
const MAX_FACES = 4;

// The winner, celebrated (picked by Caden from six, 2027-01-01): they take over the screen, their
// name slams down, then they drop into their own panel and confetti fires from both corners. Lights
// chase round the panel. It starts as the name lands (`delayMs`, the ceremony's splashAt, which
// drops to 0 when somebody skips the reveal), and only on a game's FINAL results.
//
// waiting → takeover → landing → falling → done. Every step ends by a timer, not animationend, which
// jsdom never fires and a background tab can freeze.
//
// THE TAKEOVER TAKES THE PRESS, unlike the arcade's other decoration. It hides the page, so a press
// that went through it would land on a button nobody can see, and under a room's results those
// start the next game. So any press or key just ends it early. The pinned bar and the top bar stay
// above it (z-25), in sight and working.
//
// Decoration: aria-hidden, and the name is drawn by the stylesheet so the page never says it twice
// (matchCall.js's rule). With reduced motion or a hidden tab there is only the lit edge. Results you
// came back to are not news: confetti, but no takeover and no jingle.
export default function Celebrate({ players = [], name = '', delayMs = 0 }) {
  const accent = useCoverGame()?.accent;
  const [still] = useState(prefersStill);
  const [old] = useState(isArriving);
  const [phase, setPhase] = useState('waiting');
  const ring = useRef(null);
  const canvas = useRef(null);
  const fx = useRef(null);
  const [landing, setLanding] = useState(null);
  const sign = signStyle(accent);

  useEffect(() => {
    if (still || phase === 'done') return undefined;
    // Where the winner's own panel is, for the faces to fly to.
    const land = () => {
      const box = ring.current?.parentElement?.firstElementChild?.getBoundingClientRect();
      setLanding(box ? { x: box.left, y: box.top, w: box.width, h: box.height } : null);
      setPhase('landing');
    };
    const [ms, next] = {
      waiting: [delayMs, () => setPhase(old ? 'falling' : 'takeover')],
      takeover: [TAKEOVER_MS, land],
      landing: [LAND_MS, () => setPhase('falling')],
      falling: [CONFETTI_MS, () => setPhase('done')],
    }[phase];
    const id = setTimeout(next, ms);
    if (phase !== 'takeover') return () => clearTimeout(id);
    window.addEventListener('pointerdown', land);
    window.addEventListener('keydown', land);
    return () => {
      clearTimeout(id);
      window.removeEventListener('pointerdown', land);
      window.removeEventListener('keydown', land);
    };
  }, [still, old, phase, delayMs]);

  const live = phase !== 'waiting' && phase !== 'done';
  useEffect(() => {
    if (!live || !canvas.current) return undefined;
    const look = getComputedStyle(canvas.current);
    const colors = ['--sign', '--sign-ink', '--text-color-pop-pink', '--text-color-pop-amber', '--text-color-pop-purple', '--color-paper']
      .map((token) => look.getPropertyValue(token).trim()).filter(Boolean);
    fx.current = confettiOn(canvas.current, colors);
    return () => { fx.current?.stop(); fx.current = null; };
  }, [live]);
  useEffect(() => {
    if (phase === 'falling') fx.current?.cannons();
    if (phase !== 'takeover') return undefined;
    const id = setTimeout(() => fx.current?.ring(window.innerWidth / 2, window.innerHeight * 0.45), SLAM_MS);
    return () => clearTimeout(id);
  }, [phase]);

  const jingle = live && !old;
  useEffect(() => (jingle ? jingleStarts() : undefined), [jingle]);
  useStepCues([{ atMs: WIN_AT_MS, name: 'win' }], jingle && 'win');

  const faces = players.slice(0, MAX_FACES);
  const words = players.length > MAX_FACES && name.length > 40 ? `${players.length} winners` : name;
  return (
    <>
      <span ref={ring} aria-hidden="true" data-celebrate="" className="winner-lights" style={{ ...sign, '--at': `${delayMs}ms` }} />
      {live && createPortal(
        <>
          {(phase === 'takeover' || phase === 'landing') && (
            <div aria-hidden="true" className="takeover" data-landing={phase === 'landing' ? '' : undefined} style={sign}>
              <span className="takeover-page" />
              <span className="takeover-lines" />
              <div className="takeover-show" data-count={faces.length}>
                <div className="takeover-faces">
                  {faces.map((p, i) => (
                    <TakeoverFace key={p.id} player={p} at={i} to={landing && { ...landing, slot: i, slots: faces.length }} />
                  ))}
                </div>
                <span className="takeover-name" data-word={words} style={{ '--letters': Math.max(4, words.length) }} />
              </div>
            </div>
          )}
          <canvas ref={canvas} aria-hidden="true" className="confetti" data-phase={phase} style={sign} />
        </>,
        document.body,
      )}
    </>
  );
}

function TakeoverFace({ player, at, to }) {
  const portrait = usePlayerPortrait(player);
  const el = useRef(null);
  // Measured once the landing starts: how far to its own share of the panel, and how much smaller.
  useEffect(() => {
    if (!to || !el.current) return;
    const { offsetWidth: size } = el.current;
    const from = el.current.getBoundingClientRect();
    if (!size) return;
    const share = to.w / to.slots;
    el.current.style.setProperty('--dx', `${to.x + share * (to.slot + 0.5) - (from.left + from.width / 2)}px`);
    el.current.style.setProperty('--dy', `${to.y + to.h / 2 - (from.top + from.height / 2)}px`);
    el.current.style.setProperty('--shrink', share / size);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per landing
  }, [!to]);
  return (
    <div ref={el} className="takeover-face" style={{ '--tilt': at % 2 ? '9deg' : '-9deg' }}>
      <Portrait portrait={portrait} name={player.name} initialClass="text-9xl" />
    </div>
  );
}
