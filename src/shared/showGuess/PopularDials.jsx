import SettingHelp from '../components/SettingHelp';
import { Field, Select } from '../ui';
import NumberInput from '../ui/NumberInput';
import { POPULARITY_LEVELS, getPopularityLevel } from './popularity';
import { YEAR_MIN, YEAR_MAX, yearRangeIsOpen } from './showPool';

/**
 * The popular pool's two dials on a character game's settings card: how well
 * known the shows are (a quantile of the pack's own popularity) and their
 * years. Lifted out of AniGuessSettings when AniFake needed the same pair.
 *
 * `blurbs` replaces a level's own line, by level id: those were written for a
 * pool of the table's lists ("the more popular half of what you share").
 */
export default function PopularDials({ idPrefix, values, onChange, blurbs = {} }) {
  const level = getPopularityLevel(values.popularity);
  return (
    <>
      <Field label="How well known" htmlFor={`${idPrefix}-popularity`} className="mb-2">
        <Select
          id={`${idPrefix}-popularity`}
          value={values.popularity}
          blurbs={POPULARITY_LEVELS.map((p) => ({ id: p.id, blurb: blurbs[p.id] ?? p.blurb }))}
          onChange={(e) => onChange('popularity', e.target.value)}
        >
          {POPULARITY_LEVELS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </Select>
      </Field>
      <SettingHelp className="mb-3" forPick>{blurbs[level.id] ?? level.blurb}</SettingHelp>
      <div className="mb-2 flex flex-col gap-4 sm:flex-row">
        <Field label="From year" htmlFor={`${idPrefix}-year-from`} className="flex-1">
          <NumberInput
            id={`${idPrefix}-year-from`}
            ariaLabel="Earliest release year"
            min={YEAR_MIN}
            max={YEAR_MAX}
            value={values.yearFrom}
            onChange={(yearFrom) => onChange('yearFrom', yearFrom)}
          />
        </Field>
        <Field label="To year" htmlFor={`${idPrefix}-year-to`} className="flex-1">
          <NumberInput
            id={`${idPrefix}-year-to`}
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
          ? 'Keep the full range to include every show, even ones with no known date.'
          : 'Shows with no known date are left out.'}
      </SettingHelp>
    </>
  );
}
