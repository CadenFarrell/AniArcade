import { useId, useState } from 'react';
import { AXES, DEFAULT_AXIS_ID, axisForKind, axisForPool, getAxis, isOpinion, needsEndLabels, popularAllows } from '../axes';
import { duelAxisId } from '../duel';
import { modeSummary } from '../modeSummary';
import { BOARD_SIZE } from '../rules';
import FormatOption from './FormatOption';
import PromptEditor from './PromptEditor';
import { useReadOnly } from '../../../shared/context/readOnlyContext';
import { Badge, Button, Card, Icon } from '../../../shared/ui';

/**
 * What the table is about to play, as plain questions answered from the top:
 * what are we doing, rank what, how is it judged, which question, and where the
 * cards come from. Then the answer said back in a sentence (modeSummary).
 *
 * One card, for local setup and the lobby alike (settled with Caden 2026-12-26
 * after a playtest). It was a Format card holding a "Cards from" select, then
 * two bare Shows/Characters tabs, then two folded boxes named Opinion and
 * Facts: three containers, none saying which decided what, and the modes
 * themselves behind a fold.
 *
 * Every question shows only where it applies, and each one's answer narrows the
 * next. NOTHING ANSWERED HERE IS HELD HERE: Shows/Characters and taste/facts
 * are both read off the picked mode (`getAxis(axis)`), so there is no second
 * copy to fall out of step, saving a prompt moves the answers by itself, and
 * prefs.js has nothing new to remember.
 *
 * - A tier list is never judged, so it skips that question, and is always
 *   opinion: a fact mode drops every card missing its stat, which would quietly
 *   tier a fraction of the list.
 * - "This or that" skips "Which question?" too: its piles run from Love it to
 *   Not for me, so favourites are the only thing it can ask about (duel.js).
 * - The popular pool is asked about last and only for facts, the one kind it can
 *   play (axes.js popularAllows). First, it silently moved an opinion table onto
 *   a fact mode. The screens' own "not enough cards" banners offer it too.
 * - Online a comparison needs none of it: each list carries its own mode.
 *
 * `axis` and `onAxisChange` carry an axis SPEC, not an id (see getAxis).
 * `minCount` is how many cards this screen needs: ten for a round, two for a
 * tier list, or a playable list's badge goes red.
 */
export default function ModeCard({
  online = false, format, onFormatChange, axis, onAxisChange, pool, onPoolChange,
  rounds, scoring, counts, minCount = BOARD_SIZE,
  prompts = [], onSavePrompt, onDeletePrompt,
  // The format the lobby's one tier choice stands for: whichever is remembered,
  // since only the local builder can tell the two apart.
  tierFormat = 'tiers',
}) {
  // null = closed, {} = writing a new one, a stored prompt = editing that one.
  const [editing, setEditing] = useState(null);
  // A guest reads every question and its answers; writing a prompt is the host's.
  const readOnly = useReadOnly();
  const selected = getAxis(axis);
  const { items } = selected;
  const characters = items === 'characters';
  const noun = characters ? 'characters' : 'shows';
  const popular = pool === 'popular';
  const round = format === 'round';
  const taste = !round || isOpinion(selected);
  const comparing = online && !round;
  const duel = !online && format === 'duel';
  const forPool = (want) => (duel ? duelAxisId(want) : axisForPool(axis, want));

  const modes = AXES.filter((a) => a.items === items && isOpinion(a) === taste && (!popular || popularAllows(a.id)));
  const mine = taste ? prompts.filter((p) => getAxis(p).items === items) : [];

  const handleSave = (draft) => {
    const saved = onSavePrompt(draft);
    // Selecting what you just wrote: nobody writes a prompt they did not intend
    // to play.
    if (saved) onAxisChange(saved);
  };
  const handleDelete = (id) => {
    onDeletePrompt(id);
    // Through axisForPool: DEFAULT_AXIS_ID is a shows mode, so deleting a
    // character prompt would otherwise answer "Rank what?" differently.
    if (selected.id === id) onAxisChange(axisForPool(DEFAULT_AXIS_ID, items));
  };
  const modeButton = (spec) => {
    const a = getAxis(spec);
    return (
      <AxisButton
        axis={a}
        active={a.id === selected.id}
        count={counts?.[a.id]}
        minCount={minCount}
        onClick={() => onAxisChange(spec)}
      />
    );
  };

  return (
    <Card title="What to play" padding="lg" className="mb-6">
      <Question text="What are we doing?">
        <FormatOption
          active={round}
          onClick={() => onFormatChange('round')}
          title="Rank ten cards"
          hint="Everyone ranks the same ten cards."
        />
        {online ? (
          <FormatOption
            active={comparing}
            onClick={() => onFormatChange(tierFormat)}
            title="Compare tier lists"
            hint="Everyone sends a list they already built."
          />
        ) : (
          <>
            <FormatOption
              active={duel}
              onClick={() => onFormatChange('duel')}
              title="This or that"
              hint="Pick between two favourites at a time, and get your order with scores."
            />
            <FormatOption
              active={format === 'tiers'}
              onClick={() => onFormatChange('tiers')}
              title="Tier list"
              hint="Sort everything on your list into rows or one order, and keep it."
            />
          </>
        )}
      </Question>

      {!comparing && (
        <>
          <Question text="Rank what?" row>
            <Choice active={!characters} onClick={() => onAxisChange(forPool('shows'))}>Shows</Choice>
            <Choice active={characters} onClick={() => onAxisChange(forPool('characters'))}>Characters</Choice>
          </Question>

          {round && (
            <Question text="How is it judged?">
              <FormatOption
                active={taste}
                onClick={() => onAxisChange(axisForKind(axis, 'opinion'))}
                title="Guess a friend’s taste"
                hint="One player ranks honestly. Everyone else guesses their order."
              />
              <FormatOption
                active={!taste}
                onClick={() => onAxisChange(axisForKind(axis, 'fact'))}
                title="Real facts"
                hint="One right answer, from AniList’s numbers."
              />
            </Question>
          )}

          {!duel && (
            <Question text="Which question?">
              {mine.map((prompt) => (
                <div key={prompt.id} className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">{modeButton(prompt)}</div>
                  {!readOnly && <button
                    type="button"
                    aria-label={`Edit ${getAxis(prompt).label}`}
                    onClick={() => setEditing(prompt)}
                    className="focus-pop grid h-11 w-11 flex-shrink-0 place-items-center rounded-pop-sm
                      text-lg hover:bg-wash"
                  >
                    <Icon name="pencil" />
                  </button>}
                </div>
              ))}
              {modes.map((a) => <div key={a.id}>{modeButton(a.id)}</div>)}
              {/* Seeded with the pool on screen, so a prompt written under
                  Characters is not saved as a shows one and lost from view. */}
              {taste && readOnly && <p className="text-sm text-fg-helper">The host can also write their own question.</p>}
              {taste && !readOnly && (
                <Button variant="neutral" size="md" fullWidth onClick={() => setEditing({ items })}>
                  {mine.length > 0 ? 'New prompt' : 'Write your own prompt'}
                </Button>
              )}
            </Question>
          )}

          {!taste && (
            <Question text={`Whose ${noun}?`}>
              <FormatOption
                active={!popular}
                onClick={() => onPoolChange('lists')}
                title="Our lists"
                hint="From the lists of whoever is playing."
              />
              <FormatOption
                active={popular}
                onClick={() => onPoolChange('popular')}
                title="Any popular show"
                hint={characters
                  ? 'Main characters of well-known shows. No list needed.'
                  : 'Well-known shows, watched or not. No list needed.'}
              />
            </Question>
          )}
        </>
      )}

      <p aria-live="polite" className="border-t border-line pt-4 text-base text-fg-strong">
        {modeSummary({ axis, format, online, popular, rounds, scoring })}
      </p>

      {editing && (
        <PromptEditor
          prompt={editing}
          onSave={handleSave}
          onDelete={handleDelete}
          onClose={() => setEditing(null)}
        />
      )}
    </Card>
  );
}

/** One question and its answers, the question naming the group for a screen reader. */
function Question({ text, row = false, children }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="mb-6">
      <h3 id={id} className="mb-2 font-display text-lg font-bold text-fg-strong">{text}</h3>
      <div className={`flex gap-2 ${row ? '' : 'flex-col'}`}>{children}</div>
    </div>
  );
}

/** A short answer with nothing to explain, side by side with its opposite. */
function Choice({ active, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`focus-pop flex-1 rounded-pop-sm border-2 px-3 py-2.5 text-center
        font-display text-base font-extrabold transition-colors
        ${active
          ? 'border-pop-amber tint-pop-amber/20 text-fg-strong'
          : 'border-line bg-surface text-fg-helper hover:border-line-loud'}`}
    >
      {children}
    </button>
  );
}

// One selectable mode, a player's own prompt or one that shipped.
function AxisButton({ axis, active, count, minCount, onClick }) {
  // How many cards this mode could deal. Undefined until there is a roster to
  // count against; 0 is ordinary for a fact mode on a profile from before the
  // stats, and saying so here beats a dead Start button.
  const short = count != null && count < minCount;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`focus-pop flex w-full items-center gap-3 rounded-pop-sm border-2 px-3 py-2.5
        text-left transition-colors
        ${active
          ? 'border-pop-amber tint-pop-amber/20'
          : 'border-line bg-surface-2/40 hover:border-line-loud'}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-base font-extrabold text-fg-strong">
          {axis.label}
        </span>
        {/* Only where the name does not already say which end is #1 (axes.js). */}
        {needsEndLabels(axis) && (
          <span className="block truncate text-sm text-fg-helper">
            {axis.topLabel} → {axis.bottomLabel}
          </span>
        )}
      </span>
      {count != null && (
        <Badge tone={short ? 'red' : 'neutral'}>{count}</Badge>
      )}
    </button>
  );
}
