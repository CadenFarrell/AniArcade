import { useMemo } from 'react';
import { HostNote } from '../../../shared/components/LobbySettings';
import MoreSettings from '../../../shared/components/MoreSettings';
import ShowPicker from '../../../shared/components/ShowPicker';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import { Banner, Card, Checkbox, Field, Select } from '../../../shared/ui';
import NumberInput from '../../../shared/ui/NumberInput';
import { showsWithCharacters } from '../../../shared/utils/showFilter';
import { eligibleCharacters, fameReport, hasAnyFameData } from '../utils/pool';
import { FAME_LEVELS, getFame } from '../fame';
import { SETTING_HELP } from '../help';
import { CHARACTER_POOLS, DEFAULT_PREFS } from '../prefs';
import { CLUE_SECONDS_OPTIONS, DEFAULT_MATCH_ROUNDS, MAX_CLUE_ROUNDS } from '../rules';
import { isPopularPool } from '../../../shared/showGuess/popularPool';
import PopularDials from '../../../shared/showGuess/PopularDials';
import MatchLengthSetting from '../../../shared/components/MatchLengthSetting';

// The dial's shared lines talk about "what you share"; this pool is nobody's list.
const POPULAR_BLURBS = {
  any: 'Any show, even lesser-known ones.',
  known: 'The better-known half. Good if you haven’t compared lists.',
  popular: 'The top third. Fewer characters that nobody knows.',
  iconic: 'Only the most famous shows.',
};

/**
 * AniFake's Settings card, rendered by both AniFakeSetup and the online
 * lobby. It was the same card hand-kept in both files, and the copies had
 * already drifted — help.js exists because the card-check strings were "word
 * for word identical" by convention and were not. AniTagSettings and
 * AniTuneSettings are the precedent.
 *
 * `local` adds the one option only a shared device can use: talk mode decides
 * which screen a hot seat sees, and there is no hot seat online. The lobby
 * passes `local={false}` and a host note instead. The lobby's prefs are
 * therefore a SUBSET of local play's, which is why each caller's savePrefs
 * merges rather than replaces.
 *
 * ONE `onChange(key, value)` rather than a setter per option, for AniTagSettings'
 * reason: the lobby's `settings` object is literally what leaves the host's
 * device, and a setter per prop is the drift put back one level down.
 *
 * The mode picker is deliberately NOT in here — it sits above the card on both
 * screens, as its own decision.
 */
export default function AniFakeSettings({ values, onChange, poolEntries, local, onReset, players = [] }) {
  const { laps, sharedOnly, fame, allowRedeal, talkMode, rounds, clueSeconds } = values;
  const popular = isPopularPool(values);
  // Nothing to warn about in the popular pool: it never reads these lists or
  // the fame level (services/popularDeal.js dealFame).
  const { blind, tooTight, famous } = fameReport(popular ? [] : poolEntries, fame);
  const fameLabel = getFame(fame).label;
  // Memoized: it folds every character at the table, and a lobby's card redraws
  // on every tap anybody makes.
  const onlyShows = useMemo(() => (sharedOnly && !popular && players.length > 1
    ? showsWithCharacters(players, eligibleCharacters(players, { sharedOnly: true }).map((c) => c.id))
    : null), [players, sharedOnly, popular]);

  return (
    <Card title="Settings" action={<DetailToggle />} padding="lg" className="mb-6">
      {/* Rounds of the MATCH (each a new secret and a new fake) — not to be
          confused with clues each below, which are laps inside one. */}
      <MatchLengthSetting id="anifake-rounds" value={rounds} defaultRounds={DEFAULT_MATCH_ROUNDS} roundIs="A round is one secret character, one fake and one vote." onChange={onChange} />

      {/* Up front, as in AniGuess: whether anybody needs a list at all is the
          first thing a new table has to know. */}
      <Field label="Characters from" htmlFor="anifake-pool" className="mb-2">
        <Select id="anifake-pool" value={values.pool} blurbs={CHARACTER_POOLS} onChange={(e) => onChange('pool', e.target.value)} className="text-lg">
          {CHARACTER_POOLS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </Select>
      </Field>
      <SettingHelp className="mb-5" forPick>
        {CHARACTER_POOLS.find((p) => p.id === values.pool)?.blurb}
      </SettingHelp>

      <Field label="Clue clock" htmlFor="anifake-clue-seconds" className="mb-2">
        <Select
          id="anifake-clue-seconds"
          value={clueSeconds}
          onChange={(e) => onChange('clueSeconds', Number(e.target.value))}
          className="text-lg"
        >
          {CLUE_SECONDS_OPTIONS.map((n) => (
            <option key={n} value={n}>{n ? `${n} seconds` : 'Off'}</option>
          ))}
        </Select>
      </Field>
      <SettingHelp className="mb-5" more={SETTING_HELP.clueSeconds.more}>
        {SETTING_HELP.clueSeconds.short}
      </SettingHelp>

      {local && (
        <>
          <Checkbox
            label="Talk it out"
            checked={talkMode}
            onChange={(e) => onChange('talkMode', e.target.checked)}
            className="mb-2"
          />
          <SettingHelp indent className="mb-4" more={SETTING_HELP.talkMode.more}>
            {SETTING_HELP.talkMode.short}
          </SettingHelp>
        </>
      )}

      {/* The match length, the clue clock and talk mode stay up front (Caden,
          2026-12-01: each card shows the two or three options people change,
          so a setup screen is not seconds of scrolling). Clues each, the card
          check, which shows and how well known fold. */}
      <MoreSettings>
        <Field label="Clues each" htmlFor="anifake-laps" className="mb-2">
          <NumberInput
            id="anifake-laps"
            ariaLabel="Clues each"
            min={1}
            max={MAX_CLUE_ROUNDS}
            value={laps}
            onChange={(v) => onChange('laps', v)}
          />
        </Field>
        <SettingHelp className="mb-5" more={SETTING_HELP.laps.more}>
          {SETTING_HELP.laps.short}
        </SettingHelp>

        <Checkbox
          label="Card check before the clues"
          checked={allowRedeal}
          onChange={(e) => onChange('allowRedeal', e.target.checked)}
          className="mb-2"
        />
        {/* "A re-deal changes the character and not the role" is deliberately
            public — it is what stops anyone trying to veto their way out of being
            the fake — but the host choosing whether to offer the phase is not
            when the table needs to hear it. It is said in full where a player is
            actually looking at a card: CardCheck.jsx and SecretReveal.jsx. */}
        <SettingHelp indent className="mb-5" more={SETTING_HELP.allowRedeal.more}>
          {SETTING_HELP.allowRedeal.short}
        </SettingHelp>

        {popular ? (
          <PopularDials idPrefix="anifake" values={values} onChange={onChange} blurbs={POPULAR_BLURBS} />
        ) : (
          <>
            <ShowPicker
              players={players}
              showsOff={values.showsOff}
              onChange={(v) => onChange('showsOff', v)}
              shared={{
                label: 'Shared characters only',
                checked: sharedOnly,
                onChange: (v) => onChange('sharedOnly', v),
                help: SETTING_HELP.sharedOnly.short,
                more: SETTING_HELP.sharedOnly.more,
              }}
              onlyShows={onlyShows}
            />

            {/* htmlFor/id: Field draws a <label> but only ties it to the control
                when told which one, and an untied select reads as "combo box". */}
            <Field label="How well known" htmlFor="anifake-fame">
              <Select id="anifake-fame" value={fame} blurbs={FAME_LEVELS} onChange={(e) => onChange('fame', e.target.value)} className="text-lg">
                {FAME_LEVELS.map((f) => (
                  <option key={f.id} value={f.id}>{f.label}</option>
                ))}
              </Select>
            </Field>
            {/* The short line is the level's own blurb rather than a fixed
                sentence — it is the only place the difference between the levels is
                stated, so it has to change with the Select above it. */}
            <SettingHelp className="mb-2" forPick more={SETTING_HELP.fame.more}>
              {getFame(fame).blurb}
            </SettingHelp>
          </>
        )}
      </MoreSettings>

      {!local && (
        <HostNote />
      )}

      {/* After the fold, never inside it: a warning about a folded-away
          setting would be a problem with no visible cause. */}
      {blind && (
        <Banner tone="warning" className="mt-4">
          {/* Which of the two causes it is decides whether a re-import helps
              at all, so the copy has to name it rather than always
              recommending one. */}
          {hasAnyFameData(poolEntries)
            ? `Only some of these characters have popularity data, so “${fameLabel}” can’t be used yet.`
            : `No popularity data on these lists, so “${fameLabel}” has nothing to
               go on.`}
          {' '}Until then, the game picks a main character. To fix it, update the lists and pick
          the shows marked “Missing details”.
        </Banner>
      )}
      {tooTight && (
        <Banner tone="warning" className="mt-4">
          Only {famous} character{famous === 1 ? '' : 's'} {famous === 1 ? 'is' : 'are'}{' '}
          well known enough for “{fameLabel}”, so characters may repeat. Try a wider setting, or add more lists.
        </Banner>
      )}

      <SettingsFooter values={values} defaults={DEFAULT_PREFS} onReset={onReset} />
    </Card>
  );
}
