import { HostNote } from '../../../shared/components/LobbySettings';
import MoreSettings from '../../../shared/components/MoreSettings';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import ShowPicker from '../../../shared/components/ShowPicker';
import { showsWithCharacters } from '../../../shared/utils/showFilter';
import { boardPool } from '../utils/board';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import { Card, Field } from '../../../shared/ui';
import NumberInput from '../../../shared/ui/NumberInput';
import { DEFAULT_PREFS } from '../prefs';
import { HEAD_START, MAX_FIND, MAX_RIVALS, MIN_FIND } from '../rules';

/**
 * AniTurf's Settings card, rendered by both the local setup screen and the
 * online lobby. Nothing in it is local- or online-only, so it takes no
 * `local` prop; `host` adds the lobby's "your settings apply to everyone".
 *
 * One `onChange(key, value)`, because the lobby's settings object is what
 * leaves the host's device — a setter per option puts the drift between the
 * two screens back one level down.
 */
export default function AniTurfSettings({ values, onChange, onReset, players = [], host = false }) {
  const { sharedOnly, toFind, rivals } = values;
  return (
    <Card title="Settings" action={<DetailToggle />} padding="lg" className="mb-6">
      {/* How long a game lasts and how it plays; which shows folds. */}
      <Field label="Characters to find" htmlFor="aniturf-find" className="mb-2">
        <NumberInput
          id="aniturf-find"
          ariaLabel="Characters to find"
          min={MIN_FIND}
          max={MAX_FIND}
          value={toFind}
          onChange={(v) => onChange('toFind', v)}
        />
      </Field>
      <SettingHelp
        className="mb-2"
        more="Going first is an advantage, so that team has one more to find."
      >
        {`The team that goes first finds ${toFind}. The other team finds ${toFind - HEAD_START}.`}
      </SettingHelp>
      <Field label="Rivals" htmlFor="aniturf-rivals" className="mb-2">
        <NumberInput
          id="aniturf-rivals"
          ariaLabel="Rivals"
          min={0}
          max={MAX_RIVALS}
          value={rivals}
          onChange={(v) => onChange('rivals', v)}
        />
      </Field>
      <SettingHelp
        className="mb-2"
        more="A team that finds a rival has one fewer of its own characters to find."
      >
        Extra characters that count for whichever team finds them first.
      </SettingHelp>

      <MoreSettings>
        <ShowPicker
          players={players}
          showsOff={values.showsOff}
          onChange={(v) => onChange('showsOff', v)}
          shared={{
            label: 'Shared characters only',
            checked: sharedOnly,
            onChange: (v) => onChange('sharedOnly', v),
            help: 'Only deal characters on every player’s list.',
            more: 'With this off, characters more of you know still come up more often.',
          }}
          onlyShows={sharedOnly && players.length > 1
            ? showsWithCharacters(players, boardPool(players, { sharedOnly: true }).map((c) => c.entry.id))
            : null}
        />
      </MoreSettings>

      {host && (
        <HostNote />
      )}

      <SettingsFooter values={values} defaults={DEFAULT_PREFS} onReset={onReset} />
    </Card>
  );
}
