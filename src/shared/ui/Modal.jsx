import { useDialogLayer } from '../hooks/useDialogLayer';

// There were six hand-rolled copies of this overlay, and only three of them
// wired up Escape. Folding the hook in here means every dialog gets keyboard
// dismissal for free — and the ones that must not be dismissed (the turn-over
// acknowledgement, the resume prompt) opt out with dismissible={false}.

const WIDTHS = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

export default function Modal({
  onClose,
  dismissible = true,
  // Separate from `dismissible` because some dialogs have a destructive
  // dismiss — discarding an unfinished game, say. Escape is deliberate enough
  // to allow; a stray click on the backdrop is not.
  // The browser's back button follows it: a phone's back swipe is as easy to do
  // by accident as a stray tap.
  closeOnBackdrop = true,
  // Back goes to the screen underneath instead (ResumePrompt).
  backThrough = false,
  width = 'md',
  bare = false, // skip the panel chrome — for full-bleed announcement screens
  // The sound it opens with. null for a dialog that announces something with a
  // sound of its own (AniGuess's "Not quite!" plays `wrong`), so the two do
  // not land on top of each other.
  sound = 'open',
  // The id of the dialog's heading, so a screen reader announces it as the
  // dialog's name (ConfirmDialog passes one).
  labelledBy = undefined,
  className = '',
  children,
}) {
  const canDismiss = dismissible && typeof onClose === 'function';
  // The open sound, Escape (topmost dialog only), the inert page behind and
  // focus in and back: shared/hooks/useDialogLayer.js, which PauseScreen uses too.
  const { rootRef, panelRef } = useDialogLayer({
    onEscape: canDismiss ? onClose : null,
    onBack: backThrough ? false : (canDismiss && closeOnBackdrop ? onClose : null),
    sound,
  });

  return (
    // A click on the scrim is a pointer shortcut for closing, not the only way
    // out: the keyboard's is Escape (useDialogLayer), so the scrim needs no key
    // handler of its own.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <div
      ref={rootRef}
      // backdrop-blur as well as the scrim: an ink scrim over a busy page
      // leaves the page's own ink lines showing through as noise behind the
      // panel. Blurring them is what makes the dialog read as IN FRONT.
      //
      // Centred by the panel's `m-auto`, NOT by items-center/justify-center:
      // a flex-centred child taller than its scrolling parent overflows above
      // the top too, where no scroll can reach — a tall dialog on a phone
      // opened mid-way down with its heading cut off. An auto margin centres
      // when there is room and collapses to 0 when there is not.
      className="fixed inset-0 z-50 flex bg-scrim backdrop-blur-sm px-4 py-8 overflow-y-auto"
      onClick={canDismiss && closeOnBackdrop ? onClose : undefined}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
    >
      {/* The panel's onClick only stops a click inside reaching the scrim's
          close; it is not a control. */}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
      <div
        ref={panelRef}
        // Focusable only from code (the open above), never a Tab stop, and
        // with no ring: it is the panel, not a control.
        tabIndex={-1}
        // Without this the backdrop's onClick fires for every click inside.
        onClick={(e) => e.stopPropagation()}
        // A deeper shadow than a plain card-pop: a dialog is the one panel that
        // has to look like it is lifted off the page.
        className={`m-auto w-full outline-none ${WIDTHS[width]}
          ${bare ? '' : 'card-pop p-6 shadow-pop sm:p-8'} ${className}`}
      >
        {children}
      </div>
    </div>
  );
}
