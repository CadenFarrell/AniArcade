import { useId, useState } from 'react';
import { useReadOnly } from '../context/readOnlyContext';
import { Icon } from '../ui';

// The fold under a settings card: the options most tables never touch, one tap
// away. A settings card is the main reason setup screens read as forms — each
// had every option on screen at once, most of them ones a returning player has
// never changed — and folding them keeps the decisions people actually make
// (rounds, the timer, the mode) visible without deleting anything.
//
// Starts CLOSED on every screen, and is not remembered (Caden, 2026-12-01).
// It used to be one arcade-wide key, aniarcade_more_settings: open it once for
// one game and every setup screen in the arcade opened with every option
// showing, which is most of why setups scrolled for seconds on a phone. The
// stale key is simply never read again.
//
// Warnings never go inside a fold. A banner about a setting that is folded away
// would be a problem the player cannot see the cause of, so every card keeps
// its banners outside, after the fold.

// `about` names the fold for a screen reader, and only matters where one screen
// has two (AniQuiz's and AniTune's two settings cards): two buttons both called
// "More settings" give no way to tell which card each one opens. It is sr-only,
// after the visible words, so the spoken name still starts with them — and
// `openMoreSettings`' /more settings/ still finds every fold.
export default function MoreSettings({ children, about = '', className = '' }) {
  const [open, setOpen] = useState(false);
  const id = useId();

  const readOnly = useReadOnly();
  const toggle = () => setOpen((o) => !o);

  // A guest's copy of the card sits in a disabled fieldset (LobbySettings),
  // which would take a button with it. <summary> is not a form control.
  if (readOnly) {
    return (
      <details className={`mt-2 border-t-2 border-line pt-3 ${className}`}>
        <summary className="focus-pop -mx-1 cursor-pointer px-1 py-1 font-display text-sm font-bold text-fg-body hover:text-fg-strong">
          More settings
          {about && <span className="sr-only"> for {about}</span>}
        </summary>
        <div className="pt-4">{children}</div>
      </details>
    );
  }

  return (
    <div className={`mt-2 border-t-2 border-line pt-3 ${className}`}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={id}
        className="focus-pop -mx-1 flex items-center gap-2 px-1 py-1 font-display text-sm font-bold
          text-fg-body hover:text-fg-strong"
      >
        <Icon name="chevron" className={`transition-transform ${open ? 'rotate-90' : ''}`} />
        More settings
        {about && <span className="sr-only"> for {about}</span>}
      </button>
      <div id={id} hidden={!open} className="pt-4">
        {children}
      </div>
    </div>
  );
}
