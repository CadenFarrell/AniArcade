import { useId, useState } from 'react';
import { Button, Icon } from '../../../shared/ui';
import { MAX_GUESS } from '../rules';

/**
 * Online guessing: the box and the feed. Everyone sees every wrong guess, the
 * other team included, because half the fun of charades is what people think
 * they are looking at. A guess waiting on the actor's phone shows as
 * "checking…" to its own sender only, and one that arrived behind the right
 * answer ('late') is not shown. Newest first, beside the box on a phone.
 */
export function GuessFeed({ game, players, youId = null }) {
  const nameOf = (id) => (id === youId ? 'You' : players.find((p) => p.id === id)?.name ?? 'Someone');
  const rows = [...game.guesses].reverse()
    .filter((g) => g.verdict !== 'late' && (g.verdict !== 'pending' || g.by === youId));
  if (!rows.length) return null;
  return (
    <ul className="mb-4 max-h-56 overflow-y-auto rounded-pop border border-ink bg-surface" aria-label="Guesses">
      {rows.map((g) => (
        <li key={g.n} className="flex items-center gap-2 border-b border-line px-3 py-1.5 text-sm last:border-0">
          <span className="font-bold text-fg-strong">{nameOf(g.by)}</span>
          <span className="min-w-0 flex-1 text-fg-body [overflow-wrap:anywhere]">
            {g.text}{g.verdict === 'pending' && ': checking…'}
          </span>
          {g.verdict === 'right' && <Icon name="check" label="Right" className="text-pop-lime" />}
        </li>
      ))}
    </ul>
  );
}

/** The guess box: one line, sent with Enter or "Guess". Disabled while one is waiting. */
export function GuessBar({ onGuess, waiting = false }) {
  const [text, setText] = useState('');
  // useId, not a fixed id: the online playtest mounts every seat in one page.
  const inputId = useId();
  const send = (e) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || waiting) return;
    onGuess(clean);
    setText('');
  };
  return (
    <form onSubmit={send} className="mb-4 flex gap-2">
      <label htmlFor={inputId} className="sr-only">Your guess</label>
      <input
        id={inputId}
        type="text"
        value={text}
        maxLength={MAX_GUESS}
        autoComplete="off"
        placeholder="What is it?"
        onChange={(e) => setText(e.target.value)}
        className="focus-pop field-lit min-w-0 flex-1 rounded-pop-sm border border-ink bg-surface px-3 py-2 text-fg-strong"
      />
      <Button type="submit" variant="primary" disabled={!text.trim() || waiting}>Guess</Button>
    </form>
  );
}
