import { HostNote } from '../../../shared/components/LobbySettings';
import MoreSettings from '../../../shared/components/MoreSettings';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import ShowPicker from '../../../shared/components/ShowPicker';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import LapsSetting from '../../../shared/components/LapsSetting';
import { sharedShowKeys } from '../../../shared/utils/showFilter';
import { Card, Field, Select } from '../../../shared/ui';
import { DEFAULT_PREFS, MIN_GAME_ROUNDS, PICK_OPTIONS, SECONDS_OPTIONS } from '../prefs';

/**
 * AniName's Settings card, rendered by both the local setup screen and the
 * online lobby. Nothing in it is local- or online-only; `host` adds the
 * lobby's "your settings apply to everyone".
 *
 * One `onChange(key, value)`, because the lobby's settings object is what
 * leaves the host's device. Every option reaches only the deal (the naming time
 * is copied onto the game from it), so nothing in the room hook copies them.
 */
export default function AniNameSettings({ values, onChange, onReset, players = [], playerCount = 1, host = false }) {
  return (
    <Card title="Settings" action={<DetailToggle />} padding="lg" className="mb-6">
      <LapsSetting
        id="aniname-laps"
        label="Times everyone bids first"
        value={values.laps}
        playerCount={playerCount}
        role="the first bidder"
        minRounds={MIN_GAME_ROUNDS}
        onChange={onChange}
      />

      <Field label="Categories" htmlFor="aniname-pick" className="mb-2">
        <Select id="aniname-pick" value={values.pick} blurbs={PICK_OPTIONS} onChange={(e) => onChange('pick', e.target.value)}>
          {PICK_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
      </Field>
      <SettingHelp className="mb-4" forPick more="The first bidder changes every round, so everyone gets to pick.">
        {PICK_OPTIONS.find((o) => o.value === values.pick)?.blurb}
      </SettingHelp>

      <Field label="Time to name" htmlFor="aniname-seconds" className="mb-2">
        <Select
          id="aniname-seconds"
          value={String(values.seconds)}
          onChange={(e) => onChange('seconds', Number(e.target.value))}
        >
          {SECONDS_OPTIONS.map((s) => <option key={s} value={String(s)}>{s} seconds</option>)}
        </Select>
      </Field>
      <SettingHelp className="mb-4" more="You get the same time however high you bid. Typing on a phone is slow, so a minute is a good start.">
        How long the top bidder has to type their answers.
      </SettingHelp>

      {/* Which shows fold away (Caden, 2026-12-01: each card shows the two or
          three options people change, so a setup screen is not seconds of
          scrolling). */}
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
            help: 'Only base categories on shows everyone has on their list.',
            more: 'Answers can still come from any show.',
          }}
          onlyShows={values.sharedOnly && players.length > 1 ? sharedShowKeys(players) : null}
        />
      </MoreSettings>

      {host && (
        <HostNote />
      )}

      <SettingsFooter values={values} defaults={DEFAULT_PREFS} onReset={onReset} />
    </Card>
  );
}
