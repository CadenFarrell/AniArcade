import { useLayoutEffect } from 'react';
import { playCue } from '../shared/services/sound';
import './Doorway.css';

// The way in from the start screen (Caden, 2027-01: "going behind the counter Kachi is at... like
// she is letting you into the arcade"). She steps aside, the door behind her slides open, the
// counter parts, and you go between its halves into an aisle of lit machines. The menu's tiles then
// switch on as if they were those.
//
// Drawn inside TitleScreen's room, behind her, so it is a thing in that room. All the movement is in
// Doorway.css, hung on the `walk-in` class, and only ever there when the hub is changing scene:
// never under reduced motion. On demand with SceneGhost.jsx; without it, it is only the lights.
//
// The aisle is one flat drawing, its perspective worked out here. It was eight panels turned with CSS
// 3D, and a browser draws each of those as a layer of its own, again at every size on the way in:
// the walk ran at half speed.
const LEFT = ['pink', 'amber', 'teal', 'red'];
const RIGHT = ['blue', 'lime', 'purple', 'pink'];

// Where a point on the left wall falls, `z` deep and `y` down it, looking at (50, 52) of 100.
const at = (z, y) => `${50 - 50 / (1 + z)},${52 + (y - 52) / (1 + z)}`;
const panel = (z, top, bottom) => `M${at(z, top)}L${at(z + 0.8, top)}L${at(z + 0.8, bottom)}L${at(z, bottom)}Z`;
// A machine, top to bottom: the body, then its lit name, its screen and the ledge with the buttons.
const PARTS = [[14, 96, 0.18], [14, 23, 1], [28, 56, 0.6], [60, 64, 0.8]];

// The tiles switching on, a quarter of them to each of four climbing notes: one each would be a
// rattle. From the lights coming up, as [ms, pitch], each on its quarter's flash (scene.css's
// power-on has the same times): change one, change the other.
//
// Before them, under the walk itself, a neon lamp strikes and hums, just behind the button's click.
const HUM_MS = 120;
const BLIPS = [[350, 0.9], [580, 1], [810, 1.1], [1040, 1.2]];

export default function Doorway({ swapMs }) {
  useLayoutEffect(() => {
    const lights = document.querySelector('[data-wipe]');
    // Already set when StrictMode runs this again.
    if (!lights || lights.classList.contains('lights-late')) return;
    lights.classList.add('lights-late');
    setTimeout(() => { if (!document.hidden) playCue('hum'); }, HUM_MS);
    // Not undone on unmount: this goes with the start screen, before the lights come up. The
    // listener goes with the overlay.
    lights.addEventListener('lightsup', () => BLIPS.forEach(([ms, rate]) => setTimeout(() => {
      if (!document.hidden) playCue('blip', rate);
    }, ms)), { once: true });
  }, []);
  return (
    <div aria-hidden="true" className="doorway" style={{ '--walk': `${swapMs}ms` }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        {[LEFT, RIGHT].map((row, side) => (
          <g key={row[0]} transform={side ? 'matrix(-1 0 0 1 100 0)' : undefined}>
            {row.map((colour, i) => (
              <g key={colour} fill={`var(--text-color-pop-${colour})`}>
                {PARTS.map(([top, bottom, lit]) => <path key={top + bottom} d={panel(i * 0.95, top, bottom)} fillOpacity={lit} />)}
              </g>
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}
