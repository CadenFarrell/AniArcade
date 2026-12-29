import { useHelpDetail } from '../context/helpDetailContext';
import { useReadOnly } from '../context/readOnlyContext';

/**
 * The note under one setting, in two tiers: what it does, and — only when the
 * player has asked for it — why it matters.
 *
 * Every setup screen and online lobby used to hand-place a `<p className="ml-10
 * text-base text-fg-helper">` holding both halves at once. Four games' worth of
 * that put a two-to-four line paragraph under every single-line control, so a
 * settings card ran roughly three times taller in prose than in controls and the
 * whole thing read as a wall rather than as help. The copy is good and several
 * paragraphs carry rules the table needs, so none of it is deleted — the *why*
 * simply stops being the first thing on the screen.
 *
 * The split is nearly always where the existing paragraph already broke: its
 * opening sentence names the behaviour and the rest argues for it. Pass the
 * first as `children`, the second as `more`. A setting whose note was already one
 * line just omits `more` and renders unchanged apart from its weight.
 *
 * `forPick` marks a line that describes only the choice picked right now. A guest
 * has every choice listed with its own line (ui/Field.jsx's SettingOptions), so
 * there it would say one of them twice.
 *
 * That weight is the second half of the fix. Helper copy had drifted to three
 * different treatments across the games (`text-base text-fg-helper`, `text-sm
 * text-fg-helper`, `text-sm text-fg-subtle`), which is what made the volume read as
 * noise instead of hierarchy — there was no consistent signal for "this is the
 * secondary line". Everything routes through here now, at two weights only.
 */
export default function SettingHelp({ indent = false, more, className = '', forPick = false, children: line }) {
  const { detail } = useHelpDetail();
  const readOnly = useReadOnly();
  const children = forPick && readOnly ? null : line;
  // A note can be Detail-only (no children): a picker whose options carry their
  // own hints needs no line under them, only the argument. With Detail off it
  // takes no space at all, margin included, so the controls close up.
  if (!children && !(more && detail)) return null;

  return (
    // ml-10 lines the note up with a Checkbox's label, clearing the 7-unit box
    // plus its 3-unit gap. A note under a Field (which has no box) takes no
    // indent — hence the prop rather than baking it in — and nor does a
    // guest's, whose boxes are words.
    <div className={readOnly ? 'mt-1' : `${indent ? 'ml-10' : ''} ${className}`}>
      {children && <p className="text-sm text-fg-helper">{children}</p>}
      {/* Rendered in flow rather than as an overlay, the way every other
          disclosure in the app does it (see Combobox's note on why popovers were
          rejected): the card growing downward is the correct behaviour when the
          player has just asked for more to read. */}
      {more && detail && <p className={`${children ? 'mt-1.5' : ''} text-sm text-fg-subtle`}>{more}</p>}
    </div>
  );
}

/**
 * The switch that reveals every `more` on the screen, sized and placed to sit in
 * a Card's title row via its `action` prop.
 *
 * On every settings card that has something to reveal, not once per screen. Two
 * of them showing the same state a few hundred pixels apart (AniTune renders two
 * cards) is mild redundancy; a card full of quietly-truncated notes whose control
 * is somewhere above the fold is a feature nobody finds.
 *
 * A real <button> with aria-pressed, matching every other toggle in the app
 * (FormatOption, ModePicker, ModeCard's AxisButton) — a complete keyboard and
 * screen-reader story with no extra wiring. Renders nothing at all outside a
 * HelpDetailProvider, where it would be a control that does nothing.
 */
export function DetailToggle({ className = '' }) {
  const { detail, setDetail } = useHelpDetail();
  const readOnly = useReadOnly();
  if (!setDetail || readOnly) return null;

  return (
    <button
      type="button"
      onClick={() => setDetail(!detail)}
      aria-pressed={detail}
      // Not `sticker`/`btn-pop`: this sits inside a section heading and has to
      // read as part of it. The border is what keeps it findable at this weight.
      //
      // Lime for the on state, not amber: index.css assigns lime to yes/on/ready
      // and it is already what Checkbox fills with when ticked, so the two
      // switches on one card agree about what "on" looks like. Amber would read
      // as a warning about the setting underneath it.
      className={`focus-pop flex-shrink-0 rounded-pop-sm border-2 px-2.5 py-1
        font-display text-xs font-extrabold transition-colors
        ${detail
          ? 'border-pop-lime/60 bg-pop-lime/15 text-pop-lime'
          : 'border-line-strong text-fg-subtle hover:border-line-loud hover:text-fg-strong'}
        ${className}`}
    >
      ⓘ Detail
    </button>
  );
}
