import MoreSettings from '../../../shared/components/MoreSettings';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import ShowPicker from '../../../shared/components/ShowPicker';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import { Card, Field, Select } from '../../../shared/ui';
import { DEFAULT_PREFS, LIVES_OPTIONS, PROMPT_OPTIONS, SECONDS_OPTIONS, promptMode } from '../prefs';

/**
 * AniDodge's Settings card, rendered by both the local setup screen and the
 * online lobby. Nothing in it is local- or online-only; `host` adds the
 * lobby's "your settings apply to everyone".
 *
 * One `onChange(key, value)`, because the lobby's settings object is what
 * leaves the host's device. Lives, the clock and the prompt source are copied
 * onto the game at the start (deal.js's openGame); the shows reach the
 * dealing device through the room.
 */
export default function DodgeSettings({ values, onChange, onReset, players = [], host = false }) {
  const mode = promptMode(values);
  const chosen = PROMPT_OPTIONS.find((o) => o.id === mode);
  return (
    <Card title="Settings" action={<DetailToggle />} padding="lg" className="mb-6">
      <Field label="Prompts" htmlFor="anidodge-prompts" className="mb-2">
        <Select id="anidodge-prompts" value={mode} onChange={(e) => onChange('prompts', e.target.value)}>
          {PROMPT_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </Select>
      </Field>
      <SettingHelp className="mb-4" more="Each prompt is narrower than the last, so fewer answers fit and the dodgers are pushed toward the obvious ones — which is exactly what the judge is guessing.">
        {chosen.blurb}
      </SettingHelp>

      <div className="mb-2 grid grid-cols-2 gap-3">
        <Field label="Lives" htmlFor="anidodge-lives">
          <Select id="anidodge-lives" value={String(values.lives)} onChange={(e) => onChange('lives', Number(e.target.value))}>
            {LIVES_OPTIONS.map((n) => <option key={n} value={String(n)}>{n} {n === 1 ? 'life' : 'lives'}</option>)}
          </Select>
        </Field>
        <Field label="Time to answer" htmlFor="anidodge-seconds">
          <Select id="anidodge-seconds" value={String(values.seconds)} onChange={(e) => onChange('seconds', Number(e.target.value))}>
            {SECONDS_OPTIONS.map((s) => <option key={s} value={String(s)}>{s} seconds</option>)}
          </Select>
        </Field>
      </div>
      <SettingHelp className="mb-4" more="One name is quick to type. The clock is there so nobody waits to see what the room does.">
        Each dodger’s lives, and how long everyone has to type an answer.
      </SettingHelp>

      <MoreSettings>
        <ShowPicker players={players} showsOff={values.showsOff} onChange={(v) => onChange('showsOff', v)} className="" />
      </MoreSettings>

      {host && (
        <p className="mt-4 text-sm text-fg-subtle">You&apos;re the host — your settings apply to everyone.</p>
      )}

      <SettingsFooter values={values} defaults={DEFAULT_PREFS} onReset={onReset} />
    </Card>
  );
}
