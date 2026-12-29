import { HostNote } from '../../../shared/components/LobbySettings';
import MoreSettings from '../../../shared/components/MoreSettings';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import ShowPicker from '../../../shared/components/ShowPicker';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import { MAX_LAPS, MIN_LAPS } from '../../../shared/utils/match';
import { Card, Checkbox, Field, Select } from '../../../shared/ui';
import NumberInput from '../../../shared/ui/NumberInput';
import { ACT_SECONDS, CHOICES_RANGE, DEFAULT_PREFS } from '../prefs';
import { turnsFor } from '../rules';

const KIND_LABELS = [
  ['characters', 'Characters'],
  ['shows', 'Shows'],
  ['moves', 'Famous moves'],
];

/**
 * AniAct's Settings card, rendered by both the local setup screen and the
 * online lobby. Nothing in it is local- or online-only; `host` adds the
 * lobby's "your settings apply to everyone". One `onChange(key, value)`,
 * because the lobby's settings object is what leaves the host's device.
 */
export default function AniActSettings({ values, teams, onChange, onReset, players = [], host = false }) {
  // Not LapsSetting: its "everyone acts once" is not true of uneven teams.
  const each = turnsFor(values.laps, teams) / 2;
  return (
    <Card title="Settings" action={<DetailToggle />} padding="lg" className="mb-6">
      <Field label="Times round the table" htmlFor="aniact-laps" className="mb-2">
        <NumberInput
          id="aniact-laps"
          ariaLabel="Times round the table"
          min={MIN_LAPS}
          max={MAX_LAPS}
          value={values.laps}
          onChange={(v) => onChange('laps', v)}
        />
      </Field>
      <SettingHelp className="mb-5" more="Both teams get the same number. If one team is smaller, someone on it acts again.">
        {`Each team acts ${each} time${each === 1 ? '' : 's'}.`}
      </SettingHelp>

      <Field label="Acting time" htmlFor="aniact-time" className="mb-2">
        <Select id="aniact-time" value={values.actSeconds} onChange={(e) => onChange('actSeconds', Number(e.target.value))}>
          {ACT_SECONDS.map((s) => <option key={s} value={s}>{s} seconds</option>)}
        </Select>
      </Field>
      <SettingHelp className="mb-5">How long each turn has.</SettingHelp>

      <Checkbox
        label="Sounds allowed"
        checked={values.sounds}
        onChange={(e) => onChange('sounds', e.target.checked)}
        className="mb-2"
      />
      <SettingHelp indent className="mb-5" more="The game can’t hear you, so the table decides what counts as a word.">
        The actor can make noises, but still can’t say words.
      </SettingHelp>

      <div role="group" aria-labelledby="aniact-kinds" className="mb-5">
        <p id="aniact-kinds" className="mb-1.5 font-display text-sm font-bold text-fg-strong">What to act out</p>
        {KIND_LABELS.map(([key, label]) => (
          <Checkbox key={key} label={label} checked={values[key]} onChange={(e) => onChange(key, e.target.checked)} className="mb-2" />
        ))}
        <SettingHelp more="Moves are things like the Rasengan or Domain Expansion. They only come from shows on your lists.">
          The actor gets a mix of the ones you tick.
        </SettingHelp>
      </div>

      <MoreSettings>
        <Field label="Cards to choose from" htmlFor="aniact-choices" className="mb-2">
          <NumberInput
            id="aniact-choices"
            ariaLabel="Cards to choose from"
            min={CHOICES_RANGE.min}
            max={CHOICES_RANGE.max}
            value={values.choices}
            onChange={(v) => onChange('choices', v)}
          />
        </Field>
        <SettingHelp className="mb-5" more="Cards a teammate also knows come first. Nothing is acted twice in a game.">
          The actor picks one to act out.
        </SettingHelp>
        <ShowPicker players={players} showsOff={values.showsOff} onChange={(v) => onChange('showsOff', v)} />
      </MoreSettings>

      {host && <HostNote />}

      <SettingsFooter values={values} defaults={DEFAULT_PREFS} onReset={onReset} />
    </Card>
  );
}
