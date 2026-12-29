import { POOLS, needsLists, showKeysFor } from '../utils/pool';
import {
  ANSWER_SECONDS, ANSWER_STYLES, CATEGORY_RANGE, FORMATS, QUIZ_RANGE,
} from '../prefs';
import { BOARD, TYPED } from '../rules';
import { ROWS, TOPICS } from '../clues';
import ClockSetting from '../../../shared/components/ClockSetting';
import MoreSettings from '../../../shared/components/MoreSettings';
import ShowPicker from '../../../shared/components/ShowPicker';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import { Banner, Button, Card, Checkbox, Field, GhostButton, Icon, Select } from '../../../shared/ui';
import NumberInput from '../../../shared/ui/NumberInput';

// The format picker and both settings cards, rendered identically by QuizSetup
// and the online lobby — AniTuneSettings' arrangement, for its reason: two
// hand-kept copies of a settings card are a promise to drift. Changes go out as
// one onChange(key, value), the convention CLAUDE.md sets for settings cards.
export default function QuizSettings({
  values, onChange, report, packStatus, onRetryPack, players, disabled = false,
}) {
  const board = values.format === BOARD;

  return (
    <>
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        {FORMATS.map((f) => {
          const on = values.format === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => onChange('format', f.id)}
              disabled={disabled}
              aria-pressed={on}
              className={`focus-pop rounded-pop border-2 p-4 text-left transition-colors disabled:opacity-40
                ${on ? 'border-pop-red tint-pop-red/15' : 'border-line-strong bg-surface hover:border-line-loud'}`}
            >
              <span className="text-2xl text-pop-red"><Icon name={f.icon} /></span>
              <p className="mt-1 font-display text-lg font-extrabold text-fg-strong">{f.label}</p>
              <p className="mt-1 text-sm text-fg-helper">{f.blurb}</p>
            </button>
          );
        })}
      </div>

      <Card title="The game" action={<DetailToggle />} padding="lg" className="mb-6">
        <Field label="Answers" htmlFor="aniquiz-answer-style" className="mb-2">
          <Select
            id="aniquiz-answer-style"
            value={values.answerStyle}
            blurbs={ANSWER_STYLES}
            disabled={disabled}
            onChange={(e) => onChange('answerStyle', e.target.value)}
          >
            {ANSWER_STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </Select>
        </Field>
        <SettingHelp className="mb-5" forPick>
          {ANSWER_STYLES.find((s) => s.id === values.answerStyle)?.blurb}
        </SettingHelp>

        {board ? (
          <Field label="Categories" htmlFor="aniquiz-categories" className="mb-5">
            <NumberInput
              id="aniquiz-categories"
              ariaLabel="Categories"
              min={CATEGORY_RANGE.min}
              max={CATEGORY_RANGE.max}
              value={values.categories}
              disabled={disabled}
              onChange={(categories) => onChange('categories', categories)}
            />
          </Field>
        ) : (
          <Field label="Questions" htmlFor="aniquiz-quiz-length" className="mb-5">
            <NumberInput
              id="aniquiz-quiz-length"
              ariaLabel="Questions"
              min={QUIZ_RANGE.min}
              max={QUIZ_RANGE.max}
              value={values.quizLength}
              disabled={disabled}
              onChange={(quizLength) => onChange('quizLength', quizLength)}
            />
          </Field>
        )}

        <ClockSetting
          id="aniquiz-clock"
          label="Time to answer"
          values={values}
          onKey="timed"
          secondsKey="answerSeconds"
          times={ANSWER_SECONDS}
          onChange={onChange}
          more="With no clock, the host can reveal early."
        >
          Out of time counts as a wrong answer.
        </ClockSetting>

        {/* The board's extras — set once at most tables. The answer style, the
            length and the clock stay up front. */}
        {board && (
          <MoreSettings about="the game">
            <Checkbox
              label="Daily Double"
              checked={values.dailyDouble}
              disabled={disabled}
              onChange={(e) => onChange('dailyDouble', e.target.checked)}
              className="mb-2"
            />
            <SettingHelp
              indent
              className="mb-4"
              more="Never in the top row. A player on zero can still bet up to 1,000."
            >
              One hidden clue. Whoever finds it bets on it and answers alone.
            </SettingHelp>

            <Checkbox
              label="Final clue"
              checked={values.finalRound}
              disabled={disabled}
              onChange={(e) => onChange('finalRound', e.target.checked)}
              className="mb-2"
            />
            <SettingHelp
              indent
              className="mb-5"
              more="You see the category, place a bet, then see the clue. Everyone answers in private. A wrong answer loses your bet."
            >
              After the board, everyone bets on one last hard clue.
            </SettingHelp>
          </MoreSettings>
        )}
      </Card>

      <Card title="What clues are about" padding="lg" className="mb-6">
        <Field label="Shows" htmlFor="aniquiz-pool" className="mb-2">
          <Select
            id="aniquiz-pool"
            value={values.pool}
            blurbs={POOLS}
            disabled={disabled}
            onChange={(e) => onChange('pool', e.target.value)}
          >
            {POOLS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </Select>
        </Field>
        <SettingHelp className="mb-4" forPick>{POOLS.find((p) => p.id === values.pool)?.blurb}</SettingHelp>

        {!disabled && (
          <ShowPicker
            players={players}
            showsOff={values.showsOff}
            onChange={(v) => onChange('showsOff', v)}
            onlyShows={values.pool === 'shared' && players?.length > 1 ? showKeysFor(players, 'shared', null) : null}
            className="mb-4"
          />
        )}

        {packStatus === 'loading' && <p className="text-sm text-fg-subtle">Loading the questions…</p>}
        {packStatus === 'failed' && (
          <Banner tone="danger">
            Couldn’t load the questions.{' '}
            <Button variant="neutral" size="sm" onClick={onRetryPack}>Try again</Button>
          </Banner>
        )}
        {report && <PoolLine report={report} pool={values.pool} players={players} topicsOff={values.topicsOff} />}
      </Card>

      <TopicSwitches values={values} onChange={onChange} report={report} disabled={disabled} />
    </>
  );
}

// One switch per topic (a board column). The value is the list of ids switched
// OFF — see enabledTopics in clues.js for why that way round — and the default
// list is the `hard` topics, which wear a "Harder" tag here so a table looking
// for a tougher game knows what to turn on.
//
// Each switch carries what the pool gives that topic — distinct subjects, a
// show or a character depending on the topic, so the card calls them
// "questions" — because a player deciding whether Theme Songs is worth turning
// back on wants to see it before pressing Start, and a topic that cannot fill a
// board column should say so instead of quietly never appearing. A
// choice-only topic under typed answers says THAT instead of a count, since
// the deal leaves it out whatever the pool holds.
function TopicSwitches({ values, onChange, report, disabled }) {
  const board = values.format === BOARD;
  const typed = values.answerStyle === TYPED;
  const off = new Set(values.topicsOff ?? []);
  const countFor = new Map((report?.topics ?? []).map((t) => [t.id, t.clues]));
  const set = (id, on) => {
    const next = new Set(off);
    if (on) next.delete(id);
    else next.add(id);
    // Kept in TOPICS order so the stored value (and the reset link's
    // comparison against the default) does not depend on click order.
    onChange('topicsOff', TOPICS.filter((t) => next.has(t.id)).map((t) => t.id));
  };
  const enabled = TOPICS.length - off.size;

  return (
    <Card
      title="Categories"
      action={off.size ? (
        <GhostButton onClick={() => onChange('topicsOff', [])} disabled={disabled}>Switch all on</GhostButton>
      ) : null}
      padding="lg"
      className="mb-6"
    >
      {/* Most tables never touch these, so the switches fold away; the
          warnings below stay out of the fold. */}
      <p className="text-sm text-fg-helper">{enabled} of {TOPICS.length} categories on</p>
      <MoreSettings about="categories">
        <SettingHelp className="mb-4">
          {board
            ? 'Turn off any you don’t want.'
            : 'Switch off any you’d rather skip. Questions come from the ones left on.'}
        </SettingHelp>

        <div className="grid gap-3 sm:grid-cols-2">
          {TOPICS.map((t) => {
            const count = countFor.get(t.id);
            const typedOut = typed && t.choiceOnly;
            const thin = board && !typedOut && count != null && count < ROWS;
            return (
              <Checkbox
                key={t.id}
                checked={!off.has(t.id)}
                disabled={disabled}
                onChange={(e) => set(t.id, e.target.checked)}
                label={(
                  <span className="min-w-0">
                    <span className="block font-bold text-fg-strong">
                      {t.title}
                      {t.hard && <span className="ml-2 text-xs font-bold text-pop-amber">Harder</span>}
                    </span>
                    <span className="block text-sm text-fg-subtle">
                      {t.blurb}
                      {typedOut && (
                        <>{' · '}<span className="text-pop-amber">multiple choice only</span></>
                      )}
                      {!typedOut && count != null && (
                        <>
                          {' · '}
                          <span className={thin ? 'text-pop-amber' : ''}>
                            {thin
                              ? `only ${count} question${count === 1 ? '' : 's'}, too few to use`
                              : `${count} questions`}
                          </span>
                        </>
                      )}
                    </span>
                  </span>
                )}
              />
            );
          })}
        </div>
      </MoreSettings>

      {enabled === 0 && (
        <Banner tone="warning" className="mt-4">Every category is off. Switch at least one back on.</Banner>
      )}
      {/* Only once there are enough for a board at all — below two, PoolLine's
          "not enough to fill a game" already says it, louder. */}
      {board && enabled > 0 && report && report.playableTopics >= 2 && report.playableTopics < values.categories && (
        <p className="mt-4 text-sm text-fg-helper">
          Only {report.playableTopics} of these have enough questions, so the board will have
          {' '}{report.playableTopics} categories instead of {values.categories}.
        </p>
      )}
    </Card>
  );
}

// Says what the pool comes to in the pack's terms. "12 of 40 shows" is the line
// that matters: the pack covers a few hundred popular shows, so a table's
// shared list can be long and still mostly absent, and without the first
// number that looks like the game ignoring their lists.
function PoolLine({ report, pool, players, topicsOff }) {
  if (needsLists(pool) && !players?.length) return null;
  if (needsLists(pool) && report.requested === 0) {
    return (
      <Banner tone="warning">
        {pool === 'shared' && players.length > 1
          ? 'You have no shows in common. Pick “Shows anyone has” or “Every popular show”.'
          : 'Nobody has a list yet. Add one, or pick “Every popular show”.'}
      </Banner>
    );
  }
  return (
    <>
      <p className="text-base text-fg-body">
        {needsLists(pool)
          ? <><span className="font-bold text-fg-strong">{report.shows}</span> of {report.requested} show{report.requested === 1 ? '' : 's'} have questions</>
          : <><span className="font-bold text-fg-strong">{report.shows}</span> shows</>}
        {' · '}{report.characters} characters
      </p>
      {!report.playable && (
        <Banner tone="warning" className="mt-3">
          {topicsOff?.length
            ? 'That isn’t enough for a game. Pick more shows above, or turn on more categories below.'
            : 'That isn’t enough to fill a game. Pick more shows above.'}
        </Banner>
      )}
    </>
  );
}
