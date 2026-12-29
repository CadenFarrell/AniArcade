import { HostNote } from '../../../shared/components/LobbySettings';
import LapsSetting from '../../../shared/components/LapsSetting';
import MoreSettings from '../../../shared/components/MoreSettings';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import ShowPicker from '../../../shared/components/ShowPicker';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import { useReadOnly } from '../../../shared/context/readOnlyContext';
import { Card, Checkbox, Field, SettingOptions } from '../../../shared/ui';
import NumberInput from '../../../shared/ui/NumberInput';
import { CHOICES_RANGE, DEFAULT_PREFS, DRAW_SECONDS } from '../prefs';
import { DRAWER_PER_GUESSER, GUESS_MAX, GUESS_MIN } from '../rules';

/**
 * AniSketch's Settings card, rendered by both the local setup screen and the
 * online lobby. Nothing in it is local- or online-only; `host` adds the
 * lobby's "your settings apply to everyone". One `onChange(key, value)`,
 * because the lobby's settings object is what leaves the host's device.
 */
export default function AniSketchSettings({ values, playerCount, onChange, onReset, players = [], host = false }) {
  const readOnly = useReadOnly();
  return (
    <Card title="Settings" action={<DetailToggle />} padding="lg" className="mb-6">
      <LapsSetting id="anisketch-laps" label="Times everyone draws" value={values.laps} playerCount={playerCount} role="the drawer" onChange={onChange} />

      {readOnly ? (
        <Field label="Drawing time"><SettingOptions options={DRAW_SECONDS.map((s) => ({ id: s, label: `${s} seconds` }))} value={values.drawSeconds} /></Field>
      ) : (
      <div className="mb-2">
        <span id="anisketch-time-label" className="mb-1.5 block font-display text-sm font-bold text-fg-strong">
          Drawing time
        </span>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="anisketch-time-label">
          {DRAW_SECONDS.map((s) => {
            const on = values.drawSeconds === s;
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                aria-label={`${s} seconds`}
                onClick={() => onChange('drawSeconds', s)}
                className={`focus-pop rounded-pop-sm border-2 px-3 py-1.5 font-display font-bold
                  ${on ? 'border-ink bg-ink text-paper' : 'border-line-strong bg-surface text-fg-strong hover:border-line-loud'}`}
              >
                {s}s
              </button>
            );
          })}
        </div>
      </div>
      )}
      <SettingHelp className="mb-4" more={`A right guess scores ${GUESS_MAX} at first, down to ${GUESS_MIN} at the end. The drawer scores ${DRAWER_PER_GUESSER} for each player who gets it.`}>
        How long each drawing has.
      </SettingHelp>

      {/* How long the game runs and how long a drawing has stay up front
          (Caden, 2026-12-01: each card shows the options people change, so a
          setup screen is not seconds of scrolling); the offer and which shows
          fold. */}
      <MoreSettings>
        <Field label="Characters to choose from" htmlFor="anisketch-choices" className="mb-2">
          <NumberInput
            id="anisketch-choices"
            ariaLabel="Characters to choose from"
            min={CHOICES_RANGE.min}
            max={CHOICES_RANGE.max}
            value={values.choices}
            onChange={(v) => onChange('choices', v)}
          />
        </Field>
        <SettingHelp className="mb-5" more="They all come from the drawer’s own list. Nobody is drawn twice in a game.">
          The drawer picks one to draw.
        </SettingHelp>

        <ShowPicker players={players} showsOff={values.showsOff} onChange={(v) => onChange('showsOff', v)} />

        <Checkbox
          label="Characters others know first"
          checked={values.sharedFirst}
          onChange={(e) => onChange('sharedFirst', e.target.checked)}
          className="mb-2"
        />
        <SettingHelp indent more="If there aren’t enough, the rest come from the drawer’s own list.">
          Offer characters someone else at the table also has on their list.
        </SettingHelp>
      </MoreSettings>

      {host && <HostNote />}

      <SettingsFooter values={values} defaults={DEFAULT_PREFS} onReset={onReset} />
    </Card>
  );
}
