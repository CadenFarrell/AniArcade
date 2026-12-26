import { useReadOnly } from '../../../shared/context/readOnlyContext';
import { HostNote } from '../../../shared/components/LobbySettings';
import MoreSettings from '../../../shared/components/MoreSettings';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import ShowPicker from '../../../shared/components/ShowPicker';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import { Card, Checkbox, Field, NumberInput } from '../../../shared/ui';
import { BOARDS_RANGE, CARDS_RANGE, DEFAULT_PREFS, ROUNDS_RANGE } from '../prefs';
import { GROUP_POINTS, REASON_POINTS } from '../rules';

// The two games, as big pressed blocks (AniQuiz's and AniTune's mode choice):
// a whole match is one or the other. The words are what the bot presses.
const MODES = [
  { id: 'odd', label: 'Odd one out', blurb: 'All but one share something. Spot who doesn’t belong.' },
  { id: 'groups', label: 'Groups of four', blurb: 'Sort a board of characters into hidden groups of four.' },
];

// How a reason is given, with "Name the reason" on.
const STYLES = [
  { id: 'choose', label: 'Pick from a list' },
  { id: 'type', label: 'Type it' },
];

// Where the boards come from (boards.js). The words are what the bot presses.
const SOURCES = [
  { id: 'off', label: 'Off' },
  { id: 'mix', label: 'Mix them in' },
  { id: 'only', label: 'Only these' },
];

// A row of small pressed buttons: one choice, said by its words and aria-pressed,
// never by colour alone (the pressed one is an ink fill).
function Choice({ label, options, value, onPick }) {
  return (
    <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((o) => {
        const on = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(o.id)}
            className={`btn-pop focus-pop rounded-pop-sm! px-3 py-2 text-sm font-bold
              ${on ? 'border-ink bg-ink text-paper' : 'border-ink bg-surface text-fg-strong hover:bg-surface-2'}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * AniOut's Settings card, rendered by both the local setup screen and the
 * online lobby. Nothing in it is local- or online-only; `host` adds the
 * lobby's "your settings apply to everyone".
 *
 * One `onChange(key, value)`, because the lobby's settings object is what
 * leaves the host's device. Every option here reaches only the deal — none of
 * them is round state — so nothing in the room hook copies them. (The deal
 * itself carries `reasonStyle` per set, which is what the rules read.)
 *
 * `boardCount` is how many custom boards the table has for this game, so the
 * boards option can say what it will deal.
 */
export default function AniOutSettings({
  values, onChange, onReset, players = [], host = false, boardCount = 0,
}) {
  const readOnly = useReadOnly();
  const groups = values.mode === 'groups';
  const noun = groups ? 'Groups of four' : 'Odd one out';
  return (
    <Card title="Settings" action={<DetailToggle />} padding="lg" className="mb-6">
      <div className="mb-5 grid gap-3 sm:grid-cols-2" role="group" aria-label="Game">
        {MODES.map((m) => {
          const on = values.mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onChange('mode', m.id)}
              aria-pressed={on}
              className={`focus-pop rounded-pop border-2 p-3 text-left transition-colors
                ${on ? 'border-pop-moss tint-pop-moss/15' : 'border-line-strong bg-surface hover:border-line-loud'}`}
            >
              <span className="block font-display text-lg font-extrabold text-fg-strong">{m.label}</span>
              <span className="mt-1 block text-sm text-fg-helper">{m.blurb}</span>
            </button>
          );
        })}
      </div>

      {groups ? (
        <>
          <Field label="Boards" htmlFor="aniout-boards" className="mb-2">
            <NumberInput
              id="aniout-boards"
              ariaLabel="Boards"
              min={BOARDS_RANGE.min}
              max={BOARDS_RANGE.max}
              value={values.boards}
              onChange={(v) => onChange('boards', v)}
            />
          </Field>
          <SettingHelp className="mb-5" more="Each group shares something no other character on the board has, and every board sorts exactly one way. A list too small for four groups gets a board of three.">
            Sixteen characters a board, in four hidden groups.
          </SettingHelp>
        </>
      ) : (
        <>
          <Field label="Rounds" htmlFor="aniout-rounds" className="mb-2">
            <NumberInput
              id="aniout-rounds"
              ariaLabel="Rounds"
              min={ROUNDS_RANGE.min}
              max={ROUNDS_RANGE.max}
              value={values.rounds}
              onChange={(v) => onChange('rounds', v)}
            />
          </Field>
          <SettingHelp className="mb-5" more="No two rounds in a row are about the same kind of connection, and no character is the odd one out twice in a game.">
            One set of characters a round.
          </SettingHelp>
        </>
      )}

      <Checkbox
        label="Name the reason"
        checked={values.reasons}
        onChange={(e) => onChange('reasons', e.target.checked)}
        className="mb-2"
      />
      <SettingHelp
        indent
        className={values.reasons ? '' : 'mb-4'}
        more={groups
          ? 'A reason only pays beside a right group. The two wrong reasons on offer are true of some characters on the board — never of a whole group.'
          : 'The reason only pays beside a right pick, so it rewards knowing why over a lucky tap. The three wrong reasons are true of some of the characters — never all of the five.'}
      >
        {reasonLine(values.reasons, groups)}
      </SettingHelp>

      {values.reasons && (
        <div className="mb-4 mt-3 pl-8">
          <Choice label="How you give the reason" options={STYLES} value={values.reasonStyle} onPick={(v) => onChange('reasonStyle', v)} />
          <SettingHelp more="Picking from a list can be worked out by elimination. Typed, the app checks for the key word — the studio, the year, the show, the voice actor — and anyone else can accept a near miss at the reveal.">
            {values.reasonStyle === 'type' ? 'Type why, in your own words.' : 'Choose why from four sentences.'}
          </SettingHelp>
        </div>
      )}

      {/* The game, its length and the reason stay up front (Caden, 2026-12-01:
          each card shows the options people change, so a setup screen is not
          seconds of scrolling). The grid size, your own boards, which shows and
          the shared lean fold; ShortBanner names a folded fix in words. */}
      <MoreSettings>
        {!groups && (
          <>
            <Field label="Characters per round" htmlFor="aniout-cards" className="mb-2">
              <NumberInput
                id="aniout-cards"
                ariaLabel="Characters per round"
                min={CARDS_RANGE.min}
                max={CARDS_RANGE.max}
                value={values.cards}
                onChange={(v) => onChange('cards', v)}
              />
            </Field>
            <SettingHelp className="mb-5" more="More characters make a lucky guess less likely, but every extra one is another chance for a second odd one out, so big rounds are harder to find in a small list.">
              All but one of them share the connection.
            </SettingHelp>
          </>
        )}

        <Field label="Your own boards" className="mb-2">
          <Choice label="Your own boards" options={SOURCES} value={values.customBoards} onPick={(v) => onChange('customBoards', v)} />
        </Field>
        <SettingHelp className="mb-5" more="Build boards under “Your boards” below. Whoever made a board sits that round out, since they know the answer. Online, each player’s boards come from their own phone.">
          {boardsLine(values.customBoards, readOnly ? null : boardCount, noun)}
        </SettingHelp>

        {values.customBoards !== 'only' && (
          <ShowPicker players={players} showsOff={values.showsOff} onChange={(v) => onChange('showsOff', v)} />
        )}

        <Checkbox
          label="Shared characters first"
          checked={values.sharedOnly}
          onChange={(e) => onChange('sharedOnly', e.target.checked)}
          className="mb-2"
        />
        <SettingHelp
          indent
          more="A whole game of characters on every list is rare (a round needs five from five different shows), so when there are not enough the game deals from everyone's lists and says so. The deal leans toward characters more of you know either way."
        >
          Deal only characters on every player&apos;s list when there are enough.
        </SettingHelp>
      </MoreSettings>

      {host && (
        <HostNote />
      )}

      <SettingsFooter values={values} defaults={DEFAULT_PREFS} onReset={onReset} />
    </Card>
  );
}

// `count` is null on a guest's phone, which cannot see how many the table has.
function boardsLine(use, count, noun) {
  if (count == null) {
    return use === 'off' ? 'Off.' : use === 'only' ? 'Only boards the table made.' : 'Boards the table made join the match.';
  }
  const have = `${count} ${noun} board${count === 1 ? '' : 's'} ready.`;
  if (use === 'off') return count ? `Off. ${have}` : 'Off. Build some under “Your boards”.';
  if (use === 'only') return `A match of nothing but your boards. ${have}`;
  return `Your boards go into the match, the rest is dealt as usual. ${have}`;
}

function reasonLine(on, groups) {
  if (!on) return groups ? `Just sort the board, ${GROUP_POINTS} a group.` : 'Just pick who is out.';
  return groups ? `Pick what joins each group too, +${REASON_POINTS} a group.` : `Pick why the rest belong together too, for +${REASON_POINTS}.`;
}
