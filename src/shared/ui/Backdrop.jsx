import { useState } from 'react';
import { useCoverGame } from '../context/coverGameContext';
import { ART } from './credits';
import { accentVar } from './accents';
import { GAME_ART } from './gameArt';
import Kana from './Kana';
import { KANA } from './kanaText';

// The page behind every screen: the title screen's composition, in each game's
// own print. A greyscale public-domain woodblock with a sun disc in the game's
// ink behind it, the print MULTIPLIED over the disc so its lines stay black and
// only its paper takes the colour, and the game's name in kana down the edge.
//
// It replaced a speed-line burst, a screentone band and a brush stroke that
// every game shared and only the colour changed. They were a picture of
// nothing, and read as random shapes; the title screen, which has a real
// picture, was the one page people liked.
//
// NOTHING HERE MOVES. A full-screen animated layer is a permanent compositing
// cost on every screen in the app, so every layer is static, decorative and
// pointer-events-none, inside one fixed container a long page scrolls past.
//
// Two strengths. `bold` is for the screens between rounds — the cover, setup and
// lobby, results, the pause sheet — whose layouts pass it. The default is quiet,
// so a round (some forty call sites, and any new one) is readable without
// anybody remembering to ask.
//
// Whose page it is is decided here, so no screen has to: an explicit `game`
// (anything with `id`, `accent` and `kana`) wins; otherwise the game the hub has
// open (CoverGameContext, which reaches every screen of a game); otherwise the
// arcade's own — the brand vermilion, アニアーケード and Hiroshige's shower — on
// the hub's screens and on a component mounted alone in a test.
const ARCADE = { accent: 'pink', kana: KANA.arcade };
const ARCADE_ART = { src: ART.shower.src, focus: '60% 60%', sun: ['70%', '16%'] };

export default function Backdrop({ game = null, bold = false }) {
  const open = useCoverGame();
  const cover = game ?? open ?? ARCADE;
  const print = GAME_ART[cover.id] ?? ARCADE_ART;
  // Remembered by URL: a failed print (offline, never opened before) leaves the
  // disc, the kana and the paper, and the next game's gets its own chance.
  const [broken, setBroken] = useState(null);
  const strength = cover === ARCADE ? SHEET : (bold ? BOLD : QUIET);

  return (
    <div
      aria-hidden="true"
      data-backdrop={bold ? 'bold' : 'quiet'}
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-canvas"
      style={{ '--game-ink': accentVar(cover.accent) }}
    >
      <div className={`absolute inset-0 isolate ${strength}`}>
        <div
          className="absolute aspect-square w-[min(72%,52dvh)] -translate-x-1/2 rounded-full bg-[var(--game-ink)]"
          style={{ left: print.sun[0], top: print.sun[1] }}
        />
        {print.src !== broken && (
          <img
            src={print.src}
            alt=""
            decoding="async"
            onError={() => setBroken(print.src)}
            className="absolute inset-0 h-full w-full object-cover mix-blend-multiply"
            style={{ objectPosition: print.focus }}
          />
        )}
      </div>
      {cover.kana && <EdgeKana bold={bold}>{cover.kana}</EdgeKana>}
      {/* Grain darkens the paper too, so a round takes less of it: at the menus'
          0.22 the amber score under each face fell to 4:1 on bare paper. */}
      <div className={`paper-grain absolute inset-0 ${bold ? 'opacity-[0.22]' : 'opacity-[0.06]'}`} />
    </div>
  );
}

// Below lg the column fills the screen, so the print is behind the text and its
// strength is limited by that. From lg there is a margin beside the widest
// in-game column (Screen's `lg`, 56rem), and the print is a strip in it. Quiet
// stops short of the column, so it can be stronger than a phone's without ever
// being under a word. Bold runs in behind the cards and fades out there, and
// text that stands on the page itself takes a paper backing (Screen's Back).
//
// The hub's own pages are a column too wide to leave a margin (72rem), so theirs
// is the faint sheet at every width; the menu's banner is its loud picture.
//
// 0.05 is measured (2026-12-22, every game at a phone's width, over the darkest
// 3% of the pixels behind each line): it keeps the text ramp at 4.5:1 with the
// grain on top. At 0.07 the round's helper lines fell under. Turn it up only with
// the numbers in hand.
const SHEET = 'opacity-[0.05]';
const QUIET = `opacity-[0.05] lg:left-auto lg:w-[calc(50vw-29rem)] lg:opacity-[0.4]
  lg:[mask-image:linear-gradient(to_right,transparent,#000_5rem)]`;
const BOLD = `opacity-[0.3] lg:left-auto lg:w-[calc(50vw-24rem)] lg:opacity-100
  lg:[mask-image:linear-gradient(to_right,transparent,#000_5rem)]`;

// The name down the edge, the way a manga cover runs its title. Sized by its own
// LENGTH as well as the viewport: a fixed 12dvh fitted the six-glyph game names,
// but アニアーケード (seven) ran past the bottom of a laptop screen and vertical
// text wraps a new column rather than overflowing — a stray ド beside the rest.
// Each glyph takes about 1.12em with Kana's tracking; 5rem is the top bar plus a
// margin, and nowrap means a miscount clips instead of wrapping.
// On the left from lg, where the paper is clean: the print has the right.
// Hidden under forced colours, which would repaint it solid CanvasText.
function EdgeKana({ bold, children }) {
  return (
    <div
      className={`absolute top-16 right-[2vw] leading-none whitespace-nowrap text-[var(--game-ink)]
        opacity-[0.09] lg:right-auto lg:left-[2vw] forced-colors:hidden ${bold ? 'lg:opacity-[0.22]' : ''}`}
      style={{ fontSize: `min(22vw, 12dvh, calc((100dvh - 5rem) / ${[...children].length * 1.15}))` }}
    >
      <Kana vertical>{children}</Kana>
    </div>
  );
}
