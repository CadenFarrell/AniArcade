import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSound } from '../context/soundContext';
import { useProfileStore } from '../context/profileContext';
import { BACK, useBrowserBack } from '../hooks/useBrowserBack';
import { useConfirm } from '../hooks/useConfirm';
import { DEFAULT_MUSIC, setMusicPrefs } from '../services/musicState';
import { DEFAULT_SETTINGS, setSettings, settings } from '../services/settings';

// The gear at the end of the top bar, on every screen, mid-game too. It replaced a
// speaker and a music note (Caden, 2027-01-01): one thing on a phone's tight bar.
//
// A panel hung under the button, never a Modal: the bar's backdrop-blur makes it the
// containing block for `fixed` children (styling-assets.md), so a modal opened from
// inside it would be drawn inside a 56px strip. Escape, back and a press anywhere
// else close it. The "Reset settings" question IS a modal, so it is drawn on the
// body, and the panel closes first, or the press on its own button would close it.
//
// What is in the panel is a chunk of its own (SettingsPanel.jsx), fetched with the
// hub's other on-demand views. Not lazyGame: a failed download there is thrown, and
// up here the nearest boundary is the whole arcade's.
export default function SettingsButton({ inGame = false }) {
  const { muted, setMuted } = useSound();
  const { setNameStyle } = useProfileStore();
  const { ask, dialog } = useConfirm();
  const [open, setOpen] = useState(false);
  const [Panel, setPanel] = useState(null);
  const [failed, setFailed] = useState(false);
  const wrap = useRef(null);
  const button = useRef(null);
  const panelId = useId();
  useBrowserBack(open ? () => setOpen(false) : null, BACK.DIALOG);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    setOpen((o) => !o);
    if (Panel) return;
    setFailed(false);
    import('./SettingsPanel').then((m) => setPanel(() => m.default), () => setFailed(true));
  };

  const reset = () => {
    // Before the question, so closing it has somewhere to put focus back.
    button.current?.focus();
    setOpen(false);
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
    <div ref={wrap} className="relative">
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={muted ? 'Settings. Sound is off' : 'Settings'}
        title={muted ? 'Settings. Sound is off' : 'Settings'}
        className="group focus-pop relative grid h-10 w-10 place-items-center rounded-pop-sm
          transition-colors hover:bg-wash"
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

      {open && (
        <div
          id={panelId}
          role="group"
          aria-label="Settings"
          className="card-pop absolute right-0 top-12 z-50 max-h-[calc(100dvh-4.5rem)] w-80 max-w-[calc(100vw-1rem)]
            overflow-y-auto overscroll-contain border-[3px] p-4 shadow-pop"
        >
          {Panel && <Panel inGame={inGame} onReset={reset} />}
          {!Panel && (
            <p role="status" className="text-sm text-fg-body">
              {failed ? 'Couldn’t load the settings. Check your connection, then open this again.' : 'Loading settings…'}
            </p>
          )}
        </div>
      )}
      {dialog && createPortal(dialog, document.body)}
    </div>
  );
}
