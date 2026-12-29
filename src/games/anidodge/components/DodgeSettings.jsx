import { HostNote } from '../../../shared/components/LobbySettings';
import MoreSettings from '../../../shared/components/MoreSettings';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import ShowPicker from '../../../shared/components/ShowPicker';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import { sharedShowKeys } from '../../../shared/utils/showFilter';
import { Card, Field, Select } from '../../../shared/ui';
import {
  DEFAULT_PREFS, JUDGE_TURNS_OPTIONS, JUDGING_OPTIONS, LIVES_OPTIONS, PROMPT_OPTIONS, SECONDS_OPTIONS, judgeTurns, promptMode, takesTurns,
} from '../prefs';

/**
 * AniDodge's Settings card, rendered by both the local setup screen and the
 * online lobby. Nothing in it is local- or online-only; `host` adds the
 * lobby's "your settings apply to everyone".
 *
 * One `onChange(key, value)`, because the lobby's settings object is what
 * leaves the host's device. Lives, the clock and the prompt source are copied
 * onto the game at the start (deal.js's openGame); the shows reach the
 * dealing device through the room.
 *
 * Lives belong to one judge and turns to taking turns, so only one of the two
 * is on the card, and the hidden one never reads as a changed setting.
 */
export default function DodgeSettings({ values, onChange, onReset, players = [], host = false }) {
  const mode = promptMode(values);
  const turns = takesTurns(values);
  const judging = JUDGING_OPTIONS.find((o) => o.value === (turns ? 'turns' : 'one'));
  const shown = turns ? { ...values, lives: DEFAULT_PREFS.lives } : { ...values, judgeTurns: DEFAULT_PREFS.judgeTurns };
  const chosen = PROMPT_OPTIONS.find((o) => o.id === mode);
  return (
    <Card title="Settings" action={<DetailToggle />} padding="lg" className="mb-6">
      <Field label="Prompts" htmlFor="anidodge-prompts" className="mb-2">
        <Select id="anidodge-prompts" value={mode} blurbs={PROMPT_OPTIONS} onChange={(e) => onChange('prompts', e.target.value)}>
          {PROMPT_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </Select>
      </Field>
      <SettingHelp className="mb-4" forPick more="Each prompt is narrower than the last, so it gets harder.">
        {chosen.blurb}
      </SettingHelp>

      <Field label="Judging" htmlFor="anidodge-judging" className="mb-2">
        <Select id="anidodge-judging" value={judging.value} blurbs={JUDGING_OPTIONS} onChange={(e) => onChange('judging', e.target.value)}>
          {JUDGING_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
      </Field>
      <SettingHelp className="mb-4" forPick more={turns ? 'Nobody is knocked out, and everyone judges the same number of times.' : 'The judge can’t win or lose.'}>
        {judging.blurb}
      </SettingHelp>

      <div className="mb-2 grid grid-cols-2 gap-3">
        {turns ? (
          <Field label="Turns as judge" htmlFor="anidodge-turns">
            <Select id="anidodge-turns" value={String(judgeTurns(values))} onChange={(e) => onChange('judgeTurns', Number(e.target.value))}>
              {JUDGE_TURNS_OPTIONS.map((n) => <option key={n} value={String(n)}>{n} each</option>)}
            </Select>
          </Field>
        ) : (
          <Field label="Lives" htmlFor="anidodge-lives">
            <Select id="anidodge-lives" value={String(values.lives)} onChange={(e) => onChange('lives', Number(e.target.value))}>
              {LIVES_OPTIONS.map((n) => <option key={n} value={String(n)}>{n} {n === 1 ? 'life' : 'lives'}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Time to answer" htmlFor="anidodge-seconds">
          <Select id="anidodge-seconds" value={String(values.seconds)} onChange={(e) => onChange('seconds', Number(e.target.value))}>
            {SECONDS_OPTIONS.map((s) => <option key={s} value={String(s)}>{s} seconds</option>)}
          </Select>
        </Field>
      </div>
      <SettingHelp className="mb-4" more="The clock stops people waiting to see what everyone else does.">
        {turns
          ? 'How many rounds each player judges, and how long everyone has to type an answer.'
          : 'Each dodger’s lives, and how long everyone has to type an answer.'}
      </SettingHelp>

      <MoreSettings>
        <ShowPicker
          players={players}
          showsOff={values.showsOff}
          onChange={(v) => onChange('showsOff', v)}
          className=""
          shared={{
            label: 'Shared shows only',
            checked: values.sharedOnly,
            onChange: (v) => onChange('sharedOnly', v),
            help: 'Only base prompts on shows everyone has on their list.',
            more: 'Answers can still come from any show.',
          }}
          onlyShows={values.sharedOnly && players.length > 1 ? sharedShowKeys(players) : null}
        />
      </MoreSettings>

      {host && (
        <HostNote />
      )}

      <SettingsFooter values={shown} defaults={DEFAULT_PREFS} onReset={onReset} />
    </Card>
  );
}
