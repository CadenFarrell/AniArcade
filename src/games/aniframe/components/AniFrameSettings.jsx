import { hasLives, isRace, RACE } from '../rules';
import { MODES } from '../modes';
import { LOCAL_ENTRY_STYLES, LOCAL_RACE_STYLES, POOLS, SEASON_MODES } from '../prefs';
import { framePool } from '../deal';
import { eligibleEntries, YEAR_MIN, YEAR_MAX, yearRangeIsOpen } from '../../../shared/showGuess/showPool';
import { POPULARITY_LEVELS, getPopularityLevel } from '../../../shared/showGuess/popularity';
import MoreSettings from '../../../shared/components/MoreSettings';
import ShowPicker from '../../../shared/components/ShowPicker';
import { showKeysOf } from '../../../shared/utils/showFilter';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import { Banner, Card, Field, Icon, Select } from '../../../shared/ui';
import NumberInput from '../../../shared/ui/NumberInput';

// AniFrame's one settings card, rendered by the local setup screen and the
// online lobby alike (.claude/rules/settings-cards.md): the mode, the round, and
// where the frames come from. Every change comes back as onChange(key, value);
// prefs.js is the schema, so nothing here invents a default.
//
// `index` is the stills pack's index (shared/hooks/useStillsIndex), for the one count
// that explains the pool; `local` adds the choices only one shared device has.
export default function AniFrameSettings({ players, values, index, onChange, disabled = false, local = false }) {
  const popular = values.pool === 'popular';
  const level = getPopularityLevel(values.popularity);
  const yearNarrowed = !yearRangeIsOpen(values.yearFrom, values.yearTo);
  const inPlay = index ? framePool(players, values, index).length : null;

  return (
    <>
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {MODES.map((m) => {
          const selected = values.mode === m.id;
          return (
            <button
              key={m.id}
              onClick={() => onChange('mode', m.id)}
              disabled={disabled}
              aria-pressed={selected}
              className={`focus-pop rounded-pop border-2 p-4 text-left transition-colors disabled:opacity-40
                ${selected
                  ? 'border-pop-rust tint-pop-rust/15'
                  : 'border-line-strong bg-surface hover:border-line-loud'}`}
            >
              <span className="text-2xl text-pop-rust"><Icon name={m.icon} /></span>
              <p className="mt-1 font-display text-lg font-extrabold text-fg-strong">{m.label}</p>
              <p className="mt-1 text-sm text-fg-helper">{m.blurb}</p>
            </button>
          );
        })}
      </div>

      <Card title="The game" action={<DetailToggle />} padding="lg" className="mb-6">
        <Field label="Frames" htmlFor="aniframe-round-size" className="mb-5">
          <NumberInput
            id="aniframe-round-size"
            ariaLabel="Frames"
            min={1}
            max={30}
            value={values.roundSize}
            disabled={disabled}
            onChange={(roundSize) => onChange('roundSize', roundSize)}
          />
        </Field>

        <div className="mb-2 flex flex-col gap-4 sm:flex-row">
          <Field label="Seconds to guess" htmlFor="aniframe-guess-seconds" className="flex-1">
            <NumberInput
              id="aniframe-guess-seconds"
              ariaLabel="Guess time in seconds"
              min={8}
              max={60}
              value={values.guessSeconds}
              disabled={disabled}
              onChange={(guessSeconds) => onChange('guessSeconds', guessSeconds)}
            />
          </Field>
          {isRace(values.mode) && (
            <Field label="Seconds to answer" htmlFor="aniframe-answer-seconds" className="flex-1">
              <NumberInput
                id="aniframe-answer-seconds"
                ariaLabel="Answer time after buzzing, in seconds"
                min={3}
                max={30}
                value={values.answerSeconds}
                disabled={disabled}
                onChange={(answerSeconds) => onChange('answerSeconds', answerSeconds)}
              />
            </Field>
          )}
        </div>
        <SettingHelp
          className="mb-5"
          more="The faster you answer, the more it’s worth, up to double."
        >
          The frame zooms out over this time.
        </SettingHelp>

        {hasLives(values.mode) && (
          <Field label="Lives each" htmlFor="aniframe-lives" className="mb-5">
            <NumberInput
              id="aniframe-lives"
              ariaLabel="Starting lives"
              min={1}
              max={9}
              value={values.startingLives}
              disabled={disabled}
              onChange={(startingLives) => onChange('startingLives', startingLives)}
            />
          </Field>
        )}

        <Field label="Season" htmlFor="aniframe-season" className="mb-2">
          <Select
            id="aniframe-season"
            value={values.seasonMode}
            blurbs={SEASON_MODES}
            disabled={disabled}
            onChange={(e) => onChange('seasonMode', e.target.value)}
          >
            {SEASON_MODES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </Select>
        </Field>
        <SettingHelp
          className="mb-5"
          forPick
          more="Long shows like One Piece have no clear seasons, so only the show counts for those."
        >
          {SEASON_MODES.find((o) => o.id === values.seasonMode)?.blurb}
        </SettingHelp>

        {local && (players?.length ?? 0) > 1 && (
          <MoreSettings about="the game">
            {values.mode === RACE ? (
              <>
                <Field label="On one device" htmlFor="aniframe-local-race" className="mb-2">
                  <Select
                    id="aniframe-local-race"
                    value={values.localRace}
                    disabled={disabled}
                    onChange={(e) => onChange('localRace', e.target.value)}
                  >
                    {LOCAL_RACE_STYLES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </Select>
                </Field>
                <SettingHelp>{LOCAL_RACE_STYLES.find((o) => o.id === values.localRace)?.blurb}</SettingHelp>
              </>
            ) : (
              <>
                <Field label="On one device" htmlFor="aniframe-local-entry" className="mb-2">
                  <Select
                    id="aniframe-local-entry"
                    value={values.localEntry}
                    disabled={disabled}
                    onChange={(e) => onChange('localEntry', e.target.value)}
                  >
                    {LOCAL_ENTRY_STYLES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </Select>
                </Field>
                <SettingHelp>{LOCAL_ENTRY_STYLES.find((o) => o.id === values.localEntry)?.blurb}</SettingHelp>
              </>
            )}
          </MoreSettings>
        )}
      </Card>

      <Card title="The frames" padding="lg" className="mb-6">
        <Field label="Frames from" htmlFor="aniframe-pool" className="mb-2">
          <Select
            id="aniframe-pool"
            value={values.pool}
            blurbs={POOLS}
            disabled={disabled}
            onChange={(e) => onChange('pool', e.target.value)}
          >
            {POOLS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </Select>
        </Field>
        <SettingHelp className="mb-4" forPick>{POOLS.find((p) => p.id === values.pool)?.blurb}</SettingHelp>

        {/* The table's pick of shows only means something when the frames come
            from the table's lists. */}
        {!popular && (
          <ShowPicker
            players={players}
            showsOff={values.showsOff}
            onChange={(v) => onChange('showsOff', v)}
            disabled={disabled}
            shared={{
              label: 'Shared shows only',
              checked: values.sharedOnly,
              onChange: (v) => onChange('sharedOnly', v),
              help: 'Only use shows that everyone has on their list.',
            }}
            onlyShows={values.sharedOnly && players?.length > 1
              ? showKeysOf(eligibleEntries(players, { sharedSongsOnly: true }).map((e) => e.anime.title))
              : null}
          />
        )}

        <MoreSettings about="the frames">
          <Field label="How well known" htmlFor="aniframe-popularity" className="mb-2">
            <Select
              id="aniframe-popularity"
              value={values.popularity}
              blurbs={POPULARITY_LEVELS}
              disabled={disabled}
              onChange={(e) => onChange('popularity', e.target.value)}
            >
              {POPULARITY_LEVELS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </Select>
          </Field>
          <SettingHelp className="mb-3" forPick>{level.blurb}</SettingHelp>
          <div className="mb-2 flex flex-col gap-4 sm:flex-row">
            <Field label="From year" htmlFor="aniframe-year-from" className="flex-1">
              <NumberInput
                id="aniframe-year-from"
                ariaLabel="Earliest release year"
                min={YEAR_MIN}
                max={YEAR_MAX}
                value={values.yearFrom}
                disabled={disabled}
                onChange={(yearFrom) => onChange('yearFrom', yearFrom)}
              />
            </Field>
            <Field label="To year" htmlFor="aniframe-year-to" className="flex-1">
              <NumberInput
                id="aniframe-year-to"
                ariaLabel="Latest release year"
                min={YEAR_MIN}
                max={YEAR_MAX}
                value={values.yearTo}
                disabled={disabled}
                onChange={(yearTo) => onChange('yearTo', yearTo)}
              />
            </Field>
          </div>
          <SettingHelp>
            {yearNarrowed
              ? 'Shows with no known date are left out.'
              : 'Keep the full range to include every show, even ones with no known date.'}
          </SettingHelp>
        </MoreSettings>

        {/* Outside the fold: the number the dials above all move. */}
        {inPlay != null && (
          <p className="mt-4 text-sm text-fg-subtle">
            {inPlay} show{inPlay === 1 ? '' : 's'} with frames in play
          </p>
        )}
        {index === null && (
          <Banner tone="warning" className="mt-4">
            Couldn&apos;t load the list of frames. Check your connection, then press Start again.
          </Banner>
        )}
      </Card>
    </>
  );
}
