import { useId, useMemo, useState } from 'react';
import { useProfileStore } from '../../../shared/context/profileContext';
import {
  Badge, Button, Card, CardRow, Field, GhostButton, Input, Modal, Select,
} from '../../../shared/ui';
import Combobox from '../../../shared/ui/Combobox';
import {
  BOARD_GROUP_COUNT, MAX_SENTENCE_LEN, ODD_SIZE, normalizeBoard, parseAnswers,
} from '../boards';
import { nameFinds } from '../../../shared/utils/character';
import { abbreviationRank } from '../../../shared/utils/showAbbreviations';
import { fold } from '../connections';
import { GROUP_SIZE } from '../groups';
import { cardPool } from '../utils/pool';
import { Face } from './CardGrid';

const LETTERS = ['A', 'B', 'C', 'D'];
const MODE_LABEL = { odd: 'Odd one out', groups: 'Groups of four' };

/**
 * "Your boards": the boards this device has built (hooks/useCustomBoards.js),
 * and the way in to build one, for either game.
 *
 * Characters come from the anime lists of every profile on this device
 * (utils/pool.js's cardPool, pictured characters only), searched by name —
 * never typed in by hand, the arcade's rule for anything on a list (root
 * CLAUDE.md), and never fetched: local play touches no third-party network.
 *
 * `author`: locally the board names which profile made it, so that player can
 * sit it out (boards.seatBoards); online the author is simply this phone's seat
 * (`fixedAuthor`), whatever profile it was saved under.
 *
 * The same list-of-your-own shape as AniTag's CategoryEditor and AniWave's
 * SpectrumEditor, a fourth instance rather than a shared component for their
 * reason: a board is a different object. The discipline is what is shared —
 * the Save button is enabled by exactly the normalizer that would refuse it.
 */
export default function BoardEditor({ boards, onSave, onDelete, fixedAuthor = null }) {
  const [draft, setDraft] = useState(null);

  return (
    <Card title="Your boards" padding="lg" className="mb-6">
      <p className="mb-3 text-sm text-fg-helper">
        Make your own rounds. Turn them on under “Boards made by players” in the settings. You sit out the ones you made.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="md" onClick={() => setDraft(blank('odd', fixedAuthor))}>
          + Odd one out board
        </Button>
        <Button variant="secondary" size="md" onClick={() => setDraft(blank('groups', fixedAuthor))}>
          + Groups of four board
        </Button>
      </div>

      {boards.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-1 flex items-center justify-between gap-3">
            <span className="font-display text-xs font-extrabold text-fg-subtle">
              Built on this device
            </span>
            <Badge tone="neutral">{boards.length}</Badge>
          </div>
          {boards.map((b) => {
            const title = b.mode === 'groups' ? b.groups.map((g) => g.sentence).join(', ') : b.sentence;
            return (
              <CardRow key={b.id}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base text-fg-strong">{title}</span>
                  <span className="block text-xs text-fg-helper">{MODE_LABEL[b.mode]}</span>
                </span>
                <GhostButton aria-label={`Edit board “${title}”`} onClick={() => setDraft(toDraft(b))}>Edit</GhostButton>
                <GhostButton aria-label={`Delete board “${title}”`} onClick={() => onDelete(b.id)}>Delete</GhostButton>
              </CardRow>
            );
          })}
        </div>
      )}

      {draft && (
        <BoardForm
          draft={draft}
          setDraft={setDraft}
          fixedAuthor={fixedAuthor}
          onCancel={() => setDraft(null)}
          onSave={(board) => { if (onSave(board)) setDraft(null); }}
        />
      )}
    </Card>
  );
}

// A draft keeps the answers as the one box's raw text, so typing a comma does
// not get eaten by parsing on every keystroke.
function blank(mode, author) {
  if (mode === 'groups') {
    return {
      mode, author: author ?? '', cards: [],
      groups: Array.from({ length: BOARD_GROUP_COUNT }, () => ({ keys: [], sentence: '', answersText: '' })),
    };
  }
  return { mode, author: author ?? '', cards: [], odd: null, sentence: '', answersText: '' };
}

function toDraft(b) {
  if (b.mode === 'groups') {
    return { ...b, groups: b.groups.map((g) => ({ ...g, answersText: g.answers.join(', ') })) };
  }
  return { ...b, answersText: b.answers.join(', ') };
}

function fromDraft(d) {
  if (d.mode === 'groups') {
    return normalizeBoard({ ...d, groups: d.groups.map((g) => ({ ...g, answers: parseAnswers(g.answersText) })) });
  }
  return normalizeBoard({ ...d, answers: parseAnswers(d.answersText) });
}

function BoardForm({ draft, setDraft, fixedAuthor, onCancel, onSave }) {
  const { profiles, activeId } = useProfileStore();
  const headingId = useId();
  const people = useMemo(() => Object.values(profiles ?? {}), [profiles]);
  // Every pictured character on this device's lists: what a board is built from.
  const pool = useMemo(() => cardPool(people, {}, null), [people]);
  const author = draft.author || (fixedAuthor ?? fold(profiles?.[activeId]?.name ?? people[0]?.name ?? ''));
  const board = fromDraft({ ...draft, author });
  const taken = new Set(draft.cards.map((c) => c.key));
  const patch = (fields) => setDraft((d) => ({ ...d, ...fields }));

  const addCard = (c, groupIndex = null) => {
    const card = { key: c.key, name: c.name, series: c.series, imageUrl: c.imageUrl };
    setDraft((d) => {
      if (d.cards.some((x) => x.key === c.key)) return d;
      if (groupIndex == null) return { ...d, cards: [...d.cards, card] };
      return {
        ...d,
        cards: [...d.cards, card],
        groups: d.groups.map((g, i) => (i === groupIndex ? { ...g, keys: [...g.keys, c.key] } : g)),
      };
    });
  };
  const removeCard = (key) => setDraft((d) => ({
    ...d,
    cards: d.cards.filter((c) => c.key !== key),
    ...(d.mode === 'groups' ? { groups: d.groups.map((g) => ({ ...g, keys: g.keys.filter((k) => k !== key) })) } : {}),
    ...(d.odd === key ? { odd: null } : {}),
  }));

  return (
    <Modal onClose={onCancel} closeOnBackdrop={false} width="lg" labelledBy={headingId}>
      <h2 id={headingId} className="mb-4 font-display text-2xl font-extrabold text-fg-strong">
        {MODE_LABEL[draft.mode]} board
      </h2>

      {!fixedAuthor && people.length > 1 && (
        <Field label="Made by" htmlFor={`${headingId}-author`} className="mb-4">
          <Select id={`${headingId}-author`} value={author} onChange={(e) => patch({ author: e.target.value })}>
            {people.map((p) => <option key={p.id} value={fold(p.name)}>{p.name}</option>)}
          </Select>
        </Field>
      )}

      {pool.length === 0 && (
        <p className="mb-4 text-fg-body">Add an anime list first. Boards use characters from it.</p>
      )}

      {draft.mode === 'odd' ? (
        <>
          <Field label={`Characters (${draft.cards.length} of ${ODD_SIZE.min}–${ODD_SIZE.max})`} className="mb-2">
            {draft.cards.length < ODD_SIZE.max && (
              <CharacterSearch pool={pool} taken={taken} onPick={(c) => addCard(c)} label="Add a character" />
            )}
          </Field>
          <ul className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Board characters">
            {draft.cards.map((c) => (
              <li key={c.key} className={`flex flex-col border-ink bg-surface ${draft.odd === c.key ? 'border-[3px]' : 'border-2'}`}>
                <Face card={c} />
                <span className="px-1 pt-1 text-xs font-bold leading-tight text-fg-strong [overflow-wrap:anywhere]">{c.name}</span>
                <div className="flex flex-wrap gap-x-1 px-1 pb-1">
                  <GhostButton
                    className="text-[0.6875rem]"
                    aria-pressed={draft.odd === c.key}
                    aria-label={`${c.name} is the odd one out`}
                    onClick={() => patch({ odd: c.key })}
                  >
                    {draft.odd === c.key ? 'Odd one' : 'Make odd'}
                  </GhostButton>
                  <GhostButton className="text-[0.6875rem]" aria-label={`Remove ${c.name}`} onClick={() => removeCard(c.key)}>
                    Remove
                  </GhostButton>
                </div>
              </li>
            ))}
          </ul>
          <ConnectionFields
            idBase={`${headingId}-odd`}
            sentenceLabel="What the rest share"
            sentence={draft.sentence}
            answersText={draft.answersText}
            onSentence={(v) => patch({ sentence: v })}
            onAnswers={(v) => patch({ answersText: v })}
          />
        </>
      ) : (
        draft.groups.map((g, i) => (
          <section key={LETTERS[i]} className="mb-5 rounded-pop border border-ink p-2 sm:p-3" aria-label={`Group ${LETTERS[i]}`}>
            <h3 className="mb-2 font-display text-sm font-bold text-fg-strong">
              Group {LETTERS[i]} ({g.keys.length} of {GROUP_SIZE})
            </h3>
            {g.keys.length < GROUP_SIZE && (
              <CharacterSearch pool={pool} taken={taken} onPick={(c) => addCard(c, i)} label={`Add a character to group ${LETTERS[i]}`} />
            )}
            <ul className="my-2 grid grid-cols-4 gap-1.5">
              {g.keys.map((k) => {
                const c = draft.cards.find((x) => x.key === k) ?? { key: k, name: '?' };
                return (
                  <li key={k} className="flex flex-col overflow-hidden rounded-pop border border-ink bg-surface">
                    <Face card={c} />
                    <span className="px-1 pt-1 text-xs font-bold leading-tight text-fg-strong [overflow-wrap:anywhere]">{c.name}</span>
                    <GhostButton className="text-[0.6875rem]" aria-label={`Remove ${c.name}`} onClick={() => removeCard(k)}>Remove</GhostButton>
                  </li>
                );
              })}
            </ul>
            <ConnectionFields
              idBase={`${headingId}-g${i}`}
              sentenceLabel={`What joins group ${LETTERS[i]}`}
              sentence={g.sentence}
              answersText={g.answersText}
              onSentence={(v) => patch({ groups: draft.groups.map((x, j) => (j === i ? { ...x, sentence: v } : x)) })}
              onAnswers={(v) => patch({ groups: draft.groups.map((x, j) => (j === i ? { ...x, answersText: v } : x)) })}
            />
          </section>
        ))
      )}

      <p className="mb-3 text-sm text-fg-helper">{missing(draft, board)}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" size="lg" disabled={!board} onClick={() => onSave(board)}>
          Save board
        </Button>
        <GhostButton onClick={onCancel}>Cancel</GhostButton>
      </div>
    </Modal>
  );
}

function ConnectionFields({ idBase, sentenceLabel, sentence, answersText, onSentence, onAnswers }) {
  return (
    <>
      <Field label={sentenceLabel} htmlFor={`${idBase}-sentence`} className="mb-3">
        <Input
          id={`${idBase}-sentence`}
          value={sentence}
          onChange={(e) => onSentence(e.target.value)}
          maxLength={MAX_SENTENCE_LEN}
          placeholder="e.g. All have eaten a Devil Fruit"
        />
      </Field>
      <Field label="Answers that count (optional)" htmlFor={`${idBase}-answers`} className="mb-1">
        <Input
          id={`${idBase}-answers`}
          value={answersText}
          onChange={(e) => onAnswers(e.target.value)}
          placeholder="e.g. devil fruit, fruit"
        />
      </Field>
      <p className="mb-3 text-xs text-fg-helper">
        Words that count as right, split by commas. Leave it empty to let the others decide.
      </p>
    </>
  );
}

// What is still missing, said out loud next to a disabled Save.
function missing(draft, board) {
  if (board) return 'Ready to save.';
  if (draft.mode === 'groups') {
    const short = draft.groups.findIndex((g) => g.keys.length !== GROUP_SIZE);
    if (short >= 0) return `Group ${LETTERS[short]} needs ${GROUP_SIZE} characters.`;
    const unnamed = draft.groups.findIndex((g) => !g.sentence.trim());
    if (unnamed >= 0) return `Say what joins group ${LETTERS[unnamed]}.`;
    return 'Every group needs four different characters.';
  }
  if (draft.cards.length < ODD_SIZE.min) return `Add at least ${ODD_SIZE.min} characters.`;
  if (!draft.odd) return 'Mark which one is the odd one out.';
  if (!draft.sentence.trim()) return 'Say what the rest share.';
  return 'Check the board.';
}

// A name search over the pool, Combobox's ranking contract: "starts with",
// then "contains", capped. Picking one adds it and clears the box.
function CharacterSearch({ pool, taken, onPick, label }) {
  const [query, setQuery] = useState('');
  const q = fold(query);
  const ranked = useMemo(() => {
    if (!q) return [];
    const starts = [];
    const contains = [];
    for (const c of pool) {
      if (taken.has(c.key)) continue;
      const name = fold(c.name);
      if (name.startsWith(q)) starts.push(c);
      else if (nameFinds(name, q) || fold(c.series).includes(q) || abbreviationRank(c.series, query)) contains.push(c);
      if (starts.length >= 8) break;
    }
    return [...starts, ...contains].slice(0, 8);
  }, [pool, taken, q, query]);

  return (
    <Combobox
      value={query}
      onChange={setQuery}
      suggestions={ranked}
      onSelect={(c) => { onPick(c); setQuery(''); }}
      onSubmit={() => { if (ranked[0]) { onPick(ranked[0]); setQuery(''); } }}
      optionKey={(c) => c.key}
      renderOption={(c) => (
        <span className="min-w-0 flex-1 truncate text-base text-fg-strong">
          {c.name} <span className="text-sm text-fg-helper">({c.series})</span>
        </span>
      )}
      ariaLabel={label}
      placeholder="Search a character by name"
    />
  );
}
