import MoreSettings from '../../../shared/components/MoreSettings';
import ShowPicker from '../../../shared/components/ShowPicker';
import { showKeysOf } from '../../../shared/utils/showFilter';
import { getAssignableAnimeList } from '../utils/characterPool';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import { Card, CardRow, Checkbox, Field, NumberInput, PlaceMark, Select } from '../../../shared/ui';
import { POOLS } from '../../../shared/showGuess/popularPool';
import { POPULARITY_LEVELS, getPopularityLevel } from '../../../shared/showGuess/popularity';
import { YEAR_MIN, YEAR_MAX, yearRangeIsOpen } from '../../../shared/showGuess/showPool';
import { DEFAULT_PREFS, POSITIONS } from '../prefs';
import { DEFAULT_MATCH_ROUNDS } from '../rules';
import MatchLengthSetting from '../../../shared/components/MatchLengthSetting';

/**
 * AniGuess's Settings card, rendered by both PlayerSetup and the online
 * lobby. It was the last game still hand-keeping the card in two files, and the
 * copies had already drifted: the two screens listed the options in different
 * orders, and only local play had the detail switch. AniFakeSettings is the
 * precedent this follows.
 *
 * `local` adds the one option only a shared device can use: talk mode decides
 * which screen the hot seat sees, and there is no hot seat online. The timer is
 * on both now — online each guesser's own device runs it (OnlineGameScreen). The lobby passes
 * `local={false}` and gets the host note in their place. Its prefs are therefore
 * a SUBSET of local play's, which is why each caller's savePrefs merges.
 *
 * Draw options lead and the device-only options follow: how characters are
 * dealt is the decision every table makes, and it reads the same on both screens.
 *
 * ONE `onChange(key, value)` rather than a setter per option, for
 * AniTagSettings' reason: the lobby's `settings` object is literally what leaves
 * the host's device, and a setter per prop is the drift put back one level down.
 */
export default function AniGuessSettings({ values, onChange, local, onReset, players = [] }) {
  const { rounds, sharedShowsOnly, twoStepRandom, timerEnabled, timerSeconds, talkMode, pointsPerPosition } = values;
  const popular = values.pool === 'popular';

  // NumberInput hands over an already-parsed, already-clamped number, so this
  // only writes the slot — copied, so the array in state is never mutated.
  const updatePoints = (i, n) => {
    const updated = [...pointsPerPosition];
    updated[i] = n;
    onChange('pointsPerPosition', updated);
  };

  return (
    <Card title="Settings" action={<DetailToggle />} padding="lg" className="mb-6">
      <MatchLengthSetting id="aniguess-rounds" value={rounds} defaultRounds={DEFAULT_MATCH_ROUNDS} onChange={onChange} />

      {/* Up front: whether anybody needs a list at all is the first thing a
          new table has to know. */}
      <Field label="Characters from" htmlFor="aniguess-pool" className="mb-2">
        <Select id="aniguess-pool" value={values.pool} onChange={(e) => onChange('pool', e.target.value)}>
          {POOLS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </Select>
      </Field>
      <SettingHelp className="mb-4">
        {popular
          ? 'The main characters of well-known shows, watched or not. No list needed.'
          : 'Each player’s character comes from their own list.'}
      </SettingHelp>

      <Checkbox
        label="Enable Timer"
        checked={timerEnabled}
        onChange={(e) => onChange('timerEnabled', e.target.checked)}
        className="mb-2"
      />
      <SettingHelp indent className="mb-4">
        A countdown each turn. Asking your question stops it; running out ends your turn.
      </SettingHelp>

      {timerEnabled && (
        <div className="mb-5 ml-10 flex items-center gap-3 text-lg text-fg-strong">
          <span>Seconds:</span>
          {/* Steps by 15 — 30 to 300 in ones is 270 presses. */}
          <NumberInput
            size="sm"
            value={timerSeconds}
            min={30}
            max={300}
            step={15}
            ariaLabel="Timer seconds"
            onChange={(n) => onChange('timerSeconds', n)}
            className="w-44"
          />
        </div>
      )}

      {local && (
        <>
          <Checkbox
            label="Talk it out"
            checked={talkMode}
            onChange={(e) => onChange('talkMode', e.target.checked)}
            className="mb-2"
          />
          <SettingHelp
            indent
            className="mb-5"
            more="Nothing is typed, so instead of a question history you get a running row of
                  yes/no marks for each player's answers."
          >
            Ask your questions and say your guess out loud — the table taps what happened
            and the turn passes on that one tap.
          </SettingHelp>
        </>
      )}

      {/* Which shows, how characters are drawn and how places pay — set once
          at most tables (Caden, 2026-12-01: each card shows the two or three
          options people change, so a setup screen is not seconds of
          scrolling). The length, the timer and talk mode stay up front. The
          setup screen's own banner, outside the card, says when the shared
          setting leaves somebody nothing to be dealt. */}
      <MoreSettings>
        {/* "At least one other player", not "everyone": that is what
            getAssignableAnimeList checks, and it is all a round needs — one
            person who can answer about the show. */}
        {/* The popular pool has no lists to pick from or share; its own
            dials are how well known and how old its shows are. */}
        {popular ? (
          <PopularDials values={values} onChange={onChange} />
        ) : (
          <ShowPicker
            players={players}
            showsOff={values.showsOff}
            onChange={(v) => onChange('showsOff', v)}
            shared={{
              label: 'Shared shows only',
              checked: sharedShowsOnly,
              onChange: (v) => onChange('sharedShowsOnly', v),
              help: 'Characters only come from shows at least one other player has too.',
              more: 'Off, your character can come from a show only you have watched, and the table has to answer questions about someone they may never have seen.',
            }}
            onlyShows={sharedShowsOnly && players.length > 1
              ? showKeysOf(players.flatMap((p) => getAssignableAnimeList(p, players, true).map((a) => a.title)))
              : null}
          />
        )}

        <Checkbox
          label="Anime-first randomizer"
          checked={twoStepRandom}
          onChange={(e) => onChange('twoStepRandom', e.target.checked)}
          className="mb-2"
        />
        <SettingHelp
          indent
          className="mb-5"
          more="Off, every character is equally likely, so a show with a cast of forty comes
                up far more often than one with five."
        >
          Picks a show first, then a character from it, so every show gets an equal chance.
        </SettingHelp>

        <p className="mb-1 text-base text-fg-strong">Points per position:</p>
        {/* One per row rather than four across. Four steppers sharing a row left
            the number narrower than either of its own buttons, and the online
            lobby's max-w-md screen had no width for them at all. */}
        {POSITIONS.map(({ place, label }, i) => (
          <CardRow key={label}>
            <span className="flex items-center gap-2 text-fg-strong">
              {/* aria-hidden: the label beside it already says the place */}
              <span aria-hidden="true" className="inline-flex w-7 justify-center">
                {place && <PlaceMark place={place} />}
              </span>
              {label}
            </span>
            <NumberInput
              size="sm"
              value={pointsPerPosition[i]}
              min={0}
              max={99}
              ariaLabel={`Points for ${label}`}
              onChange={(n) => updatePoints(i, n)}
              className="w-40 flex-shrink-0"
            />
          </CardRow>
        ))}
      </MoreSettings>

      {!local && (
        <p className="mt-4 text-sm text-fg-subtle">
          You&apos;re the host — your settings apply to everyone.
        </p>
      )}

      <SettingsFooter values={values} defaults={DEFAULT_PREFS} onReset={onReset} />
    </Card>
  );
}

// The popular pool's two dials, AniFrame's and AniTune's: how well known the
// shows are (a quantile of the pack's own popularity) and their years.
function PopularDials({ values, onChange }) {
  const level = getPopularityLevel(values.popularity);
  return (
    <>
      <Field label="How well known" htmlFor="aniguess-popularity" className="mb-2">
        <Select
          id="aniguess-popularity"
          value={values.popularity}
          onChange={(e) => onChange('popularity', e.target.value)}
        >
          {POPULARITY_LEVELS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </Select>
      </Field>
      <SettingHelp className="mb-3">{level.blurb}</SettingHelp>
      <div className="mb-2 flex flex-col gap-4 sm:flex-row">
        <Field label="From year" htmlFor="aniguess-year-from" className="flex-1">
          <NumberInput
            id="aniguess-year-from"
            ariaLabel="Earliest release year"
            min={YEAR_MIN}
            max={YEAR_MAX}
            value={values.yearFrom}
            onChange={(yearFrom) => onChange('yearFrom', yearFrom)}
          />
        </Field>
        <Field label="To year" htmlFor="aniguess-year-to" className="flex-1">
          <NumberInput
            id="aniguess-year-to"
            ariaLabel="Latest release year"
            min={YEAR_MIN}
            max={YEAR_MAX}
            value={values.yearTo}
            onChange={(yearTo) => onChange('yearTo', yearTo)}
          />
        </Field>
      </div>
      <SettingHelp className="mb-5">
        {yearRangeIsOpen(values.yearFrom, values.yearTo)
          ? 'Leave at the full range to include everything, dated or not.'
          : 'Shows with no release date on file are left out while this is narrowed.'}
      </SettingHelp>
    </>
  );
}
