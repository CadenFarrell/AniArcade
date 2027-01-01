import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { BACK, useBrowserBack } from '../hooks/useBrowserBack';
import { soundSupported } from '../services/sound';
import { musicPrefs, setMusicPrefs, subscribeMusic } from '../services/musicState';
import { Checkbox } from '../ui';

// The music control beside the speaker in the top bar: a note that opens a
// small panel with the music's own switch and its volume. Separate from the
// speaker because they answer different wishes — "no sound at all" (a quiet
// room, a phone on a train) and "no music, but I still want the clicks and the
// buzzers" — and the speaker silences both.
//
// A panel hung under the button, never a Modal: the bar's backdrop-blur makes
// it the containing block for `fixed` children (styling-assets.md), so a modal
// opened from inside it would be drawn inside a 56px strip. Escape and a press
// anywhere else close it, and focus goes back to the note.
//
// Drawn like MuteToggle (token-stroked SVG, the same 40px target) and hidden
// where MuteToggle is: with no Web Audio there is no music to control.
export default function MusicButton() {
  const prefs = useSyncExternalStore(subscribeMusic, musicPrefs, musicPrefs);
  const [open, setOpen] = useState(false);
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

  if (!soundSupported()) return null;

  return (
    <div ref={wrap} className="relative">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={prefs.on ? 'Music on. Music settings' : 'Music off. Music settings'}
        title={prefs.on ? 'Music on' : 'Music off'}
        className="group focus-pop grid h-10 w-10 place-items-center rounded-pop-sm
          transition-colors hover:bg-wash"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-none stroke-fg-icon transition-colors group-hover:stroke-fg-strong">
          <path d="M9 17.5V6l10-2.5v11.5" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="6.5" cy="17.5" r="2.5" strokeWidth="2" />
          <circle cx="16.5" cy="15" r="2.5" strokeWidth="2" />
          {!prefs.on && <path d="M3.5 3.5l17 17" strokeWidth="2" strokeLinecap="round" />}
        </svg>
      </button>

      {open && (
        <div
          id={panelId}
          role="group"
          aria-label="Music"
          className="card-pop absolute right-0 top-12 z-50 w-64 border-[3px] p-4 shadow-pop"
        >
          <Checkbox
            label="Background music"
            checked={prefs.on}
            onChange={(e) => setMusicPrefs({ on: e.target.checked })}
            className="mb-3"
          />
          <label className="block text-sm text-fg-body">
            <span className="mb-1 block">Music volume</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(prefs.volume * 100)}
              disabled={!prefs.on}
              onChange={(e) => setMusicPrefs({ volume: Number(e.target.value) / 100 })}
              // h-6: Chrome's default range box is 16px tall, under WCAG 2.5.8's
              // 24px target (the playtest's target-size finding on every game).
              className="focus-pop h-6 w-full accent-ink disabled:opacity-40"
            />
          </label>
          <p className="mt-3 text-xs text-fg-subtle">
            Quieter during a round, and silent while AniTune plays a song.
          </p>
        </div>
      )}
    </div>
  );
}
