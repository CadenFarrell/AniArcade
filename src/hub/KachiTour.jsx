import { useState } from 'react';
import { KachiFace } from '../shared/components/Kachi';
import { onlineAvailable } from '../shared/services/onlineAvailable';
import { Button, Modal } from '../shared/ui';

// The tour: four cards, from "Show me around" on the welcome or "Tour" in the
// hub's footer. Never by itself: a tour nobody asked for was turned down
// (2026-12-27, players skip long directions), and this one exists because it is
// only ever a press away.
//
// A dialog, not arrows at the real buttons: those move with the screen's width,
// and the trophy is not there until there is a profile.
const STEPS = [
  {
    face: 'grin',
    title: 'Pick a game',
    text: 'Tap any game to open it. The rules come up the first time, so you don’t need to know them already.',
  },
  {
    face: 'wink',
    title: 'One device or one each',
    text: 'You can all share this device, or play online with a phone each. You choose after you open a game.',
  },
  {
    face: 'happy',
    title: 'Bring your friends',
    text: 'Press “Friends” up top to add people, see who’s online and join their room. I need someone to beat.',
    online: true,
  },
  {
    face: 'wink',
    title: 'Keep your wins',
    text: 'Once you’ve set your profile, a trophy shows up top. It keeps your wins and achievements. Mine wouldn’t fit.',
  },
];

export default function KachiTour({ onClose }) {
  const [at, setAt] = useState(0);
  // No Friends button in a build with no database, so no card about it.
  const steps = STEPS.filter((s) => onlineAvailable || !s.online);
  const step = steps[at];
  const last = at === steps.length - 1;

  return (
    // A stray click outside must not end it half way; Skip and Escape do.
    <Modal onClose={onClose} closeOnBackdrop={false} width="sm" labelledBy="tour-title">
      {/* Spoken as it changes: Next keeps the focus, so nothing else would say so.
          The height is held so Next stays put under the finger from card to card. */}
      <div aria-live="polite" className="text-center" style={{ minHeight: '17rem' }}>
        <KachiFace face={step.face} className="mx-auto mb-4 h-28 w-28" />
        <h2 id="tour-title" className="mb-2 font-display text-2xl font-extrabold text-fg-strong">{step.title}</h2>
        <p className="text-fg-body">{step.text}</p>
      </div>
      <p className="mb-3 text-center text-sm text-fg-subtle">{at + 1} of {steps.length}</p>
      <Button variant="primary" size="lg" fullWidth onClick={last ? onClose : () => setAt(at + 1)}>
        {last ? 'Done' : 'Next'}
      </Button>
      {/* Hidden rather than gone on the last card, or the whole dialog would shrink and
          move Done away from where Next was. */}
      <button
        type="button"
        onClick={onClose}
        style={{ visibility: last ? 'hidden' : 'visible' }}
        className="focus-pop mt-5 min-h-6 w-full rounded-pop-sm text-sm text-fg-subtle hover:text-fg-strong"
      >
        Skip
      </button>
    </Modal>
  );
}
