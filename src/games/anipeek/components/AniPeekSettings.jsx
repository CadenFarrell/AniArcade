import { HostNote } from '../../../shared/components/LobbySettings';
import MoreSettings from '../../../shared/components/MoreSettings';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import ShowPicker from '../../../shared/components/ShowPicker';
import { showsWithCharacters } from '../../../shared/utils/showFilter';
import { portraitPool } from '../utils/pool';
import { Card, Checkbox, Field, Select } from '../../../shared/ui';
import NumberInput from '../../../shared/ui/NumberInput';
import { ANSWER_STYLES, DEFAULT_PREFS, ROUNDS_RANGE } from '../prefs';
import { HINT_COST } from '../rules';

/**
 * AniPeek's Settings card, rendered by both the local setup screen and the
 * online lobby. Nothing in it is local- or online-only; `host` adds the
 * lobby's "your settings apply to everyone".
 *
 * One `onChange(key, value)`, because the lobby's settings object is what
 * leaves the host's device. Every option here reaches only the deal — none of
 * them is round state — so nothing in the room hook copies them.
 */
export default function AniPeekSettings({ values, onChange, onReset, players = [], host = false }) {
  return (
    <Card title="Settings" action={<DetailToggle />} padding="lg" className="mb-6">
      <Field label="Rounds" htmlFor="anipeek-rounds" className="mb-2">
        <NumberInput
          id="anipeek-rounds"
          ariaLabel="Rounds"
          min={ROUNDS_RANGE.min}
          max={ROUNDS_RANGE.max}
          value={values.rounds}
          onChange={(v) => onChange('rounds', v)}
        />
      </Field>
      <SettingHelp className="mb-5" more="A different player bids first each round. Pick a multiple of the number of players so everyone goes first equally often.">
        A round is one portrait to name.
      </SettingHelp>

      <Field label="Answers" htmlFor="anipeek-answer-style" className="mb-2">
        <Select
          id="anipeek-answer-style"
          value={values.answerStyle}
          blurbs={ANSWER_STYLES}
          onChange={(e) => onChange('answerStyle', e.target.value)}
        >
          {ANSWER_STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </Select>
      </Field>
      <SettingHelp className="mb-5" forPick>
        {ANSWER_STYLES.find((s) => s.id === values.answerStyle)?.blurb}
      </SettingHelp>

      <Checkbox
        label="Hint cards"
        checked={values.hints}
        onChange={(e) => onChange('hints', e.target.checked)}
        className="mb-2"
      />
      <SettingHelp
        indent
        className="mb-4"
        more="Hints are the show’s studio, year, format and source. One we don’t know is greyed out."
      >
        {values.hints
          ? `The bidder can swap ${HINT_COST} tiles for a fact about the show.`
          : 'Pictures only.'}
      </SettingHelp>

      {/* Which shows fold away (Caden, 2026-12-01: each card shows the two or
          three options people change, so a setup screen is not seconds of
          scrolling). The setup screen's own banner says when the shared
          switch leaves too few. */}
      <MoreSettings>
        <ShowPicker
          players={players}
          showsOff={values.showsOff}
          onChange={(v) => onChange('showsOff', v)}
          shared={{
            label: 'Shared characters only',
            checked: values.sharedOnly,
            onChange: (v) => onChange('sharedOnly', v),
            help: 'Only deal characters on every player’s list.',
            more: 'With this off, characters more of you know still come up more often.',
          }}
          onlyShows={values.sharedOnly && players.length > 1
            ? showsWithCharacters(players, portraitPool(players, { sharedOnly: true }).map((c) => c.entry.id))
            : null}
          className=""
        />
      </MoreSettings>

      {host && (
        <HostNote />
      )}

      <SettingsFooter values={values} defaults={DEFAULT_PREFS} onReset={onReset} />
    </Card>
  );
}
