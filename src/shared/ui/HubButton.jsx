import { createPortal } from 'react-dom';
import { useTopBar } from '../context/topBarContext';
import { BACK, useBrowserBack } from '../hooks/useBrowserBack';
import { useConfirm } from '../hooks/useConfirm';
import { playSound } from '../services/sound';
import { useCoverGame } from '../context/coverGameContext';

// The persistent way home. It lives at the left end of the top bar on every
// in-game screen — including each game's local/online menu — so no flow can
// dead-end and the exit never moves between views.
//
// Render it ONCE per flow, at the game root (`<Game>Game.jsx` for the menu,
// `LocalGame.jsx` for local play, RoomShell for a room) — never per screen.
// Rendering it per screen is what let AniRank wire the round's copy to its
// back-to-setup handler, so a button reading "Hub" returned to setup for a
// release; it is also why AniFake's pass-and-play screens had no exit at all,
// since each new screen had to remember to add one. A root button covers every
// screen the router can reach, including the ones nobody thought about.
//
// The hub's own list editor uses it too (HubScreen.jsx), where "Hub" is literal:
// that view is inside the hub, so leaving it lands on the menu.
//
// IT PORTALS INTO THE BAR rather than being lifted into it. The game owns the
// handler and the `confirm` (only it knows whether a round is in progress), and
// a portal lets it keep both while the button appears in the bar HubScreen
// draws. With no bar at all — a component test mounting one game on its own —
// it places itself in the corner as it always did, so nothing that renders a
// game outside the hub loses its exit.
//
// Labelled "Hub" with a house rather than "← Hub" on purpose — several screens
// have their own in-flow "← Back" (AniRank's "← Leave the game", AniFake's "← Leave
// the round", "← Back to setup" on the results screens), and two arrow-prefixed
// controls stacked on top of each other read as the same button. That is the
// division to keep: **Hub leaves the flow, "← Back" steps within it.** The
// stepping half is Screen's `onBack`/`backLabel` (shared/ui/Screen.jsx), which
// renders in-flow at the top of the column so it scrolls instead of competing
// with this fixed control. The house is drawn, not 🏠, so it is ink like the
// rest of the bar; the accessible name stays exactly "Hub".
//
// The browser's back button presses this one too (hooks/useBrowserBack.js): the
// question while there is a `confirm` (and a second press answers it: leave), and the way home where the screen has no
// "← Back" of its own. It only ever presses a button already on the screen. Do
// not make it undo the last screen instead. There is no router, most screen sequences are derived rather than stored (see LocalRound.jsx), and
// reversing one would re-reveal a secret, undo a locked-in placement, or — online,
// where `view` is shared room state — rewind the round for every other player.
// Back-nav belongs on the specific screens where going back is provably safe.

// `confirm`, when set, guards the exit — used only while a round is actually in
// progress, since setup and results have nothing to lose. A string is the line
// under the heading ("This game will be lost."), with "Leave the game?" as the
// heading; `{ title, message }` names both (a room's "Leave the room?").
//
// It asks with PauseScreen, the game's own full-screen "paused" sheet, never
// window.confirm: the browser's box looked pasted in, said "OK", and on a phone
// held every other device's room updates while it was open.
//
// THE SHEET RENDERS BESIDE THE PORTAL, NOT IN IT. TopBar has backdrop-blur,
// which makes the bar the containing block for `fixed` descendants, so a sheet
// portalled with the button would be drawn 56px tall inside the bar.
const DEFAULT_TITLE = 'Leave the game?';

export default function HubButton({ onClick, confirm = null }) {
  const bar = useTopBar();
  const { ask, dialog } = useConfirm();

  // In a game, going back has a sound of its own (HubScreen's backToMenu).
  const inGame = useCoverGame();
  const leave = () => {
    if (!inGame) playSound('back');
    onClick();
  };

  const press = (byBack) => {
    if (!confirm) {
      leave();
      return;
    }
    const { title = DEFAULT_TITLE, message = null } = typeof confirm === 'string' ? { message: confirm } : confirm;
    ask({ kind: 'pause', title, message, confirmLabel: 'Leave to the hub', onConfirm: leave, byBack });
  };
  useBrowserBack(() => press(true), confirm ? BACK.ASK : BACK.HOME);

  const button = (
    <button
      type="button"
      onClick={() => press()}
      className={`group focus-pop flex h-10 items-center gap-1.5 rounded-pop-sm border border-ink
        bg-surface px-3 font-display text-sm font-bold text-fg-strong
        transition-colors hover:bg-ink hover:text-paper
        ${bar ? '' : 'fixed top-2 left-2 z-40'}`}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"
        className="h-4 w-4 fill-none stroke-fg-strong transition-colors group-hover:stroke-paper">
        <path d="M3.5 11 12 4l8.5 7M6 9.5V20h4.5v-5.5h3V20H18V9.5" strokeWidth="2.2"
          strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      Hub
    </button>
  );

  // A bar exists but has not attached its slot yet — one frame, on mount.
  // Nothing rather than the corner fallback, or the button flashes in the
  // wrong place.
  let placed = null;
  if (!bar) placed = button;
  else if (bar.left) placed = createPortal(button, bar.left);
  return (
    <>
      {placed}
      {dialog}
    </>
  );
}
