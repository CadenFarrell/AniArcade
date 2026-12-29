import MoreSettings from '../../../shared/components/MoreSettings';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import ShowPicker from '../../../shared/components/ShowPicker';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import { Button, Card, Checkbox, Field } from '../../../shared/ui';
import NumberInput from '../../../shared/ui/NumberInput';
import { SETTING_HELP, sharedOnlyHelp } from '../help';
import { DEFAULT_PREFS, MAX_GUESS_SECONDS, MIN_GUESS_SECONDS } from '../prefs';
import LapsSetting from '../../../shared/components/LapsSetting';
import { needsCardPool } from '../rules';
import { showsWithCharacters } from '../../../shared/utils/showFilter';
import { CARD_POOLS, eligibleCards, poolNoun } from '../utils/cards';

/**
 * AniWave's Settings card, rendered by both WavelengthSetup and the online
 * lobby. AniTagSettings and AniTuneSettings are the precedent. The two copies
 * had already drifted: local play's reset link sat outside the card, under
 * Start, while the lobby's sat inside it.
 *
 * `online` adds the timer. It only makes sense where everyone dials at once,
 * not on a hot seat being passed round a table, so the lobby offers a SUPERSET
 * of local play's options — which is why each screen's savePrefs merges rather
 * than replaces, and why the footer compares only the keys the caller holds:
 * `values` is exactly that set on both screens.
 *
 * Everything about the card pool renders only in the modes that deal
 * (`needsCardPool`), so the default typed-clue path stays the shortest settings
 * card in the arcade. See CLAUDE.md on why that default is load-bearing.
 *
 * ONE `onChange(key, value)` for AniTagSettings' reason: the lobby's object IS
 * what leaves the host's device.
 */
// The shows the shared card pool can still deal, for the picker's list: a show
// card's id is its show key already, a character card's is the folded name.
function sharedCardShows(players, cardPool) {
  const ids = eligibleCards(players, { pool: cardPool, sharedOnly: true }).map((c) => c.id);
  return cardPool === 'shows' ? ids : showsWithCharacters(players, ids);
}

export default function WavelengthSettings({
  values, onChange, eligible, playerCount, online = false, onReset, players = [],
}) {
  const { laps, clueMode, cardPool, sharedOnly, timed, guessSeconds } = values;
  const needsCards = needsCardPool(clueMode);
  const noun = poolNoun(cardPool);
  const sharedHelp = sharedOnlyHelp({ noun });
  const defaults = Object.fromEntries(Object.keys(values).map((k) => [k, DEFAULT_PREFS[k]]));

  return (
    <Card title="Settings" action={<DetailToggle />} padding="lg" className="mb-6">
      <LapsSetting id="aniwave-laps" value={laps} playerCount={playerCount} role="the psychic" onChange={onChange} />

      {needsCards && (
        <>
          <Field label="Cards" className="mb-2">
            <div className="flex gap-3">
              {CARD_POOLS.map((pool) => (
                <Button
                  key={pool}
                  variant={cardPool === pool ? 'secondary' : 'neutral'}
                  size="md"
                  fullWidth
                  aria-pressed={cardPool === pool}
                  onClick={() => onChange('cardPool', pool)}
                >
                  {pool === 'shows' ? 'Shows' : 'Characters'}
                </Button>
              ))}
            </div>
          </Field>
          <SettingHelp className="mb-2" more={SETTING_HELP.cardPool.more}>
            {SETTING_HELP.cardPool.short}
          </SettingHelp>

          {/* The count itself, not only the warning, and outside the fold: a
              mode can be perfectly playable and still narrow a small shared
              list more than anyone expected, and the number is what tells a
              table to look under More settings at the shared switch. */}
          <p className="text-sm text-fg-helper">
            {eligible} {noun} to draw from
            {sharedOnly && playerCount > 1 && ' (shared by everyone)'}
          </p>

          {/* Which shows, and the shared switch, fold away (Caden, 2026-12-01:
              each card shows the options people change). The setup screen's
              own banners, outside the card, say when the pool runs short. */}
          <MoreSettings className={online ? 'mb-5' : ''}>
            <ShowPicker
              players={players}
              showsOff={values.showsOff}
              onChange={(v) => onChange('showsOff', v)}
              shared={{
                label: 'Shared cards only',
                checked: sharedOnly,
                onChange: (v) => onChange('sharedOnly', v),
                help: sharedHelp.short,
                more: sharedHelp.more,
              }}
              onlyShows={sharedOnly && players.length > 1 ? sharedCardShows(players, cardPool) : null}
              className=""
            />
          </MoreSettings>
        </>
      )}

      {online && (
        <>
          <Checkbox
            label="Time the guessing"
            checked={timed}
            onChange={(e) => onChange('timed', e.target.checked)}
            className="mb-2"
          />
          <SettingHelp indent className="mb-5" more={SETTING_HELP.timed.more}>
            {SETTING_HELP.timed.short}
          </SettingHelp>

          {timed && (
            <Field label="Seconds to guess" htmlFor="aniwave-seconds">
              <NumberInput
                id="aniwave-seconds"
                ariaLabel="Seconds to guess"
                min={MIN_GUESS_SECONDS}
                max={MAX_GUESS_SECONDS}
                step={5}
                value={guessSeconds}
                onChange={(v) => onChange('guessSeconds', v)}
              />
            </Field>
          )}
        </>
      )}

      <SettingsFooter values={values} defaults={defaults} onReset={onReset} />
    </Card>
  );
}
