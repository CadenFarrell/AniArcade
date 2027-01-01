import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useSound } from '../context/soundContext';
import { useProfileStore } from '../context/profileContext';
import { useConfirm } from '../hooks/useConfirm';
import { DEFAULT_MUSIC, setMusicPrefs } from '../services/musicState';
import { DEFAULT_SETTINGS, setSettings, settings } from '../services/settings';
import { Modal } from '../ui';

// The gear at the end of the top bar, on every screen, mid-game too. It replaced a
// speaker and a music note (Caden, 2027-01-01): one thing on a phone's tight bar.
//
// It opens the same big window as How to play (Sheet.jsx). Drawn on the BODY, and the
// reset's question beside it: the bar's backdrop-blur makes it the containing block for
// `fixed` children (styling-assets.md), so a dialog inside it would fill a 56px strip.
//
// The window is a chunk of its own (SettingsPanel.jsx), fetched with the hub's other
// on-demand views. Not lazyGame: a failed download there is thrown, and up here the
// nearest boundary is the whole arcade's. While it loads the gear only dims: a "Loading"
// dialog would take the focus, and the window after it could not give it back to the gear.
export default function SettingsButton({ inGame = false }) {
  const { muted, setMuted } = useSound();
  const { setNameStyle } = useProfileStore();
  const { ask, dialog } = useConfirm();
  const [open, setOpen] = useState(false);
  const [Panel, setPanel] = useState(null);
  const [failed, setFailed] = useState(false);
  const close = () => setOpen(false);
  const loading = open && !Panel && !failed;

  const show = () => {
    setOpen(true);
    if (Panel) return;
    setFailed(false);
    import('./SettingsPanel').then((m) => setPanel(() => m.default), () => setFailed(true));
  };

  const reset = () => {
    ask({
      title: 'Reset settings?',
      message: `Everything in Settings goes back to how it started.${
        settings().offline ? ' Friends will be able to see you’re online again.' : ''
      } Your lists, wins and friends stay, and so do each game’s own options.`,
      confirmLabel: 'Reset settings',
      onConfirm: () => {
        setSettings(DEFAULT_SETTINGS);
        setMusicPrefs(DEFAULT_MUSIC);
        setMuted?.(false);
        setNameStyle('english');
      },
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-haspopup="dialog"
        aria-busy={loading || undefined}
        aria-label={muted ? 'Settings. Sound is off' : 'Settings'}
        title={muted ? 'Settings. Sound is off' : 'Settings'}
        className="group focus-pop relative grid h-10 w-10 place-items-center rounded-pop-sm
          transition-colors hover:bg-wash aria-busy:opacity-50"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6 fill-none stroke-fg-icon transition-colors group-hover:stroke-fg-strong">
          <path
            d="M10.3 3h3.4l.5 2.6 1.9 1.1 2.5-.9 1.7 3-2 1.7v2.2l2 1.7-1.7 3-2.5-.9-1.9 1.1-.5 2.6h-3.4l-.5-2.6-1.9-1.1-2.5.9-1.7-3 2-1.7v-2.2l-2-1.7 1.7-3 2.5.9 1.9-1.1z"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="11.6" r="2.8" strokeWidth="2" />
        </svg>
        {/* Sound off is the one setting worth seeing from outside. */}
        {muted && (
          <svg viewBox="0 0 24 24" aria-hidden="true" className="absolute bottom-0.5 right-0.5 h-4 w-4 rounded-full bg-surface fill-none stroke-fg-strong">
            <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>

      {createPortal(
        <>
          {open && Panel && <Panel inGame={inGame} onReset={reset} onClose={close} />}
          {open && failed && (
            <Modal onClose={close} width="sm">
              <p role="alert" className="text-fg-body">
                Couldn’t load the settings. Check your connection, then open this again.
              </p>
            </Modal>
          )}
          {dialog}
        </>,
        document.body,
      )}
    </>
  );
}
