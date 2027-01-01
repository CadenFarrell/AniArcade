import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useCoverGame } from '../context/coverGameContext';
import { useStepCues } from '../hooks/useStepCues';
import { WIN_AT_MS, isArriving, jingleStarts } from '../services/moments';
import { signStyle } from '../ui/accents';
import { prefersStill } from '../utils/motion';
import './Celebrate.css';

const PIECES = 40;
export const CONFETTI_MS = 2200;

// The winner, celebrated: lights chase round their panel and confetti in the game's colour falls
// over the screen, as the name lands (`delayMs`, the ceremony's splashAt, which drops to 0 when
// somebody skips the reveal). Drawn inside the Splash panel, and only on a game's FINAL results.
//
// Decoration: aria-hidden, and nothing in it takes a press. With reduced motion or a hidden tab
// the panel keeps its lit edge and no confetti falls. Ends by a timer, not animationend, which
// jsdom never fires and a background tab can freeze.
//
// The win jingle goes with the confetti, a beat after the stamp, and not for results you came back to.
export default function Celebrate({ delayMs = 0 }) {
  const accent = useCoverGame()?.accent;
  const [still] = useState(prefersStill);
  const [old] = useState(isArriving);
  const [phase, setPhase] = useState('waiting'); // waiting | falling | done

  useEffect(() => {
    if (still || phase === 'done') return undefined;
    const id = phase === 'waiting'
      ? setTimeout(() => setPhase('falling'), delayMs)
      : setTimeout(() => setPhase('done'), CONFETTI_MS);
    return () => clearTimeout(id);
  }, [still, phase, delayMs]);

  const jingle = phase === 'falling' && !old;
  useEffect(() => (jingle ? jingleStarts() : undefined), [jingle]);
  useStepCues([{ atMs: WIN_AT_MS, name: 'win' }], jingle && 'win');

  return (
    <>
      <span aria-hidden="true" data-celebrate="" className="winner-lights" style={{ ...signStyle(accent), '--at': `${delayMs}ms` }} />
      {phase === 'falling' && createPortal(
        <div aria-hidden="true" className="confetti" style={signStyle(accent)}>
          {/* Spread by arithmetic, not chance, so a re-render never moves a piece mid-fall. */}
          {Array.from({ length: PIECES }, (_, i) => (
            <i key={i} style={{ '--x': `${(i * 61) % 100}%`, '--late': `${(i * 37) % 500}ms`, '--turn': `${(i % 2 ? 1 : -1) * (400 + ((i * 83) % 500))}deg` }} />
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
