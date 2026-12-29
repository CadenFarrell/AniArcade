import { useReadOnly } from '../../../shared/context/readOnlyContext';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import MoreSettings from '../../../shared/components/MoreSettings';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import { Card, Checkbox, Field } from '../../../shared/ui';
import NumberInput from '../../../shared/ui/NumberInput';
import OptionRow from './OptionRow';
import { SETTING_HELP, capHelp, customCount, poolCount } from '../help';
import {
  CATEGORY_POOLS, CATEGORY_SOURCES, DEFAULT_PREFS, MAX_ROUNDS, MIN_ROUNDS,
  POOL_LABELS, SOURCE_LABELS,
} from '../prefs';
import { MAX_CAP, MIN_CAP } from '../rules';
import { poolSize } from '../categories';

/**
 * Every option AniTag remembers, rendered once.
 *
 * IT WAS THE SAME HUNDRED LINES IN TWO FILES. AniTagSetup and OnlineLobby are
 * near-twins that offer an identical set here, and CLAUDE.md's warning about
 * exactly that pair is what this closes: two copies of a settings card drift one
 * edit at a time, and the drift is invisible until somebody plays the other half
 * of the game. anirank's FormatOption is the precedent at the level of a single
 * control; this is the same argument at the level of the card.
 *
 * IT IS TWO CARDS, NOT ONE. The old card held five settings and up to three
 * paragraphs of grey text each, with `mb-5` doing the work of both a section
 * break and a line break — so nothing grouped and the eye had nowhere to rest.
 * They split cleanly along a real line: what the game IS, and how long it runs.
 *
 * ONE `onChange(key, value)` RATHER THAN FIVE SETTERS, because the two callers
 * hold their state differently — the lobby also has to assemble a `settings`
 * object that is literally what leaves the host's device — and five props each
 * would put the drift back one level down.
 */
export default function AniTagSettings({
  values, onChange, playerCount = 0, customCategories = [], onReset, online = false,
}) {
  const { rounds, proposalCap, categoryPool, categorySource, useCustom, opinionCategories, hints } = values;
  const picked = categorySource === 'table';
  // A guest's phone knows its own written categories, never the host's.
  const readOnly = useReadOnly();
  const size = poolSize(categoryPool, useCustom ? customCategories : [], { opinion: opinionCategories });

  return (
    <>
      <Card title="The game" action={<DetailToggle />} padding="lg" className="mb-6">
        {/* First, because the hint inside each option is the fastest way to
            explain a game somebody has not played. Both pairs sit side by side
            with one-line hints, and the only note under either is the Detail
            one (Caden, 2026-12-06: stacked, with a line under each pair
            repeating its boxes, this card ran twice as tall as any other
            game's). The wrapper carries the gap, since with Detail off the note
            renders nothing. */}
        <div className="mb-5">
          <Field label="Who picks categories">
            <div className="grid grid-cols-2 gap-2">
              {CATEGORY_SOURCES.map((s) => (
                <OptionRow
                  key={s}
                  active={categorySource === s}
                  onClick={() => onChange('categorySource', s)}
                  title={SOURCE_LABELS[s].label}
                  hint={(online && SOURCE_LABELS[s].onlineBlurb) || SOURCE_LABELS[s].blurb}
                />
              ))}
            </div>
          </Field>
          <SettingHelp className="mt-2" more={SETTING_HELP.categorySource.more} />
        </div>

        <div className="mb-5">
          <Field label="Categories about">
            <div className="grid grid-cols-2 gap-2">
              {CATEGORY_POOLS.map((p) => (
                <OptionRow
                  key={p}
                  active={categoryPool === p}
                  onClick={() => onChange('categoryPool', p)}
                  title={POOL_LABELS[p].label}
                  hint={`Name a ${POOL_LABELS[p].noun} at a time`}
                />
              ))}
            </div>
          </Field>
          <SettingHelp className="mt-2" more={SETTING_HELP.categoryPool.more} />
        </div>

        {/* Up front rather than folded: it decides how hard the game is, and a
            table that found "Never shuts up" impossible should be able to see
            why without opening anything. */}
        <Checkbox
          label="Opinion categories too"
          checked={opinionCategories}
          onChange={(e) => onChange('opinionCategories', e.target.checked)}
          className="mb-2"
        />
        <SettingHelp indent className="mb-3" more={SETTING_HELP.opinionCategories.more}>
          {SETTING_HELP.opinionCategories.short}
        </SettingHelp>
        {/* Beside it for the same reason: these two decide how hard it is. */}
        <Checkbox
          label="Hints"
          checked={hints}
          onChange={(e) => onChange('hints', e.target.checked)}
          className="mb-2"
        />
        <SettingHelp indent className="mb-3">{SETTING_HELP.hints.short}</SettingHelp>
        <p className="text-sm text-fg-helper">
          {poolCount({ size, players: playerCount, pool: categoryPool, picked })}
        </p>
      </Card>

      <Card title="Length" padding="lg" className="mb-6">
        <Field label="Rounds" htmlFor="anitag-rounds" className="mb-2">
          <NumberInput
            id="anitag-rounds"
            ariaLabel="Rounds"
            min={MIN_ROUNDS}
            max={MAX_ROUNDS}
            value={rounds}
            onChange={(v) => onChange('rounds', v)}
          />
        </Field>
        <SettingHelp more={SETTING_HELP.rounds.more}>
          {SETTING_HELP.rounds.short}
        </SettingHelp>

        {/* How long a round runs per player, and whether your own written
            categories join the draw — rounds stay up front. */}
        <MoreSettings>
          {/* "Per round" rather than "per turn", and the change is not cosmetic:
              names are spent one at a time as the seat goes round, so this is the
              size of a player's whole round rather than the length of one sitting. */}
          <Field label="Names each, per round" htmlFor="anitag-cap" className="mb-2">
            <NumberInput
              id="anitag-cap"
              ariaLabel="Names each, per round"
              min={MIN_CAP}
              max={MAX_CAP}
              value={proposalCap}
              onChange={(v) => onChange('proposalCap', v)}
            />
          </Field>
          <SettingHelp className="mb-5" more={SETTING_HELP.proposalCap.more}>
            {SETTING_HELP.proposalCap.short} {!readOnly && capHelp}
          </SettingHelp>

          <Checkbox
            label={readOnly ? 'The host’s own categories too' : picked ? 'Offer my own categories too' : 'Deal my own categories too'}
            checked={useCustom}
            onChange={(e) => onChange('useCustom', e.target.checked)}
            className="mb-2"
          />
          <SettingHelp indent more={SETTING_HELP.useCustom.more}>
            {readOnly ? SETTING_HELP.useCustom.guest : `${SETTING_HELP.useCustom.short} ${customCount(customCategories)}`}
          </SettingHelp>
        </MoreSettings>

        <SettingsFooter values={values} defaults={DEFAULT_PREFS} onReset={onReset} />
      </Card>
    </>
  );
}
