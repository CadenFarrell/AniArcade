import { useState } from 'react';
import { Button, Card, Field, Input } from '../../../shared/ui';
import { answersFor, promptText } from '../answers';
import { PROMPT_MAX } from '../prompts';
import { MODES, promptRefusal } from '../rules';

// The judge's half of the prompt phase: pick one of the dealt rungs ("Use
// “…”", which the bots press), or write one ("Your prompt", "Use this
// prompt"). Everyone else sees who they are waiting on. The prompt is public,
// so on one device the judge picks with the table watching.
export default function PromptPanel({ game, index, mine, judgeName, onPick, onWrite }) {
  if (!mine) {
    const doing = game.mode === MODES.WRITE ? 'write' : game.mode === MODES.PICK ? 'pick' : 'deal';
    return (
      <Card padding="lg" className="mb-4 text-center">
        <p className="text-lg text-fg-body">
          {doing === 'deal' ? 'Dealing the prompt…' : `Waiting for ${judgeName} to ${doing} the prompt…`}
        </p>
      </Card>
    );
  }
  if (game.mode === MODES.WRITE) return <WritePrompt onWrite={onWrite} />;
  if (!game.options.length) {
    return (
      <Card padding="lg" className="mb-4 text-center">
        <p className="text-lg text-fg-body">Dealing the options…</p>
      </Card>
    );
  }
  return (
    <section className="mb-4" aria-labelledby="anidodge-options">
      <h3 id="anidodge-options" className="mb-2 font-display text-sm font-bold uppercase tracking-[0.2em] text-fg-helper">
        Pick the next prompt
      </h3>
      <ul className="flex flex-col gap-2">
        {game.options.map((rung, i) => {
          const text = promptText(rung);
          const n = index ? answersFor(index, rung).size : null;
          return (
            // Position is the option's identity: the list is dealt once a round.
            <li key={i}>
              <button
                type="button"
                aria-label={`Use “${text}”`}
                onClick={() => onPick(i)}
                className="btn-pop focus-pop flex w-full items-center justify-between gap-3 border-ink bg-surface px-4 py-3 text-left"
              >
                <span className="font-display text-lg font-bold uppercase leading-tight tracking-wide text-fg-strong">{text}</span>
                {n != null && <span className="shrink-0 text-sm text-fg-helper">{n} on record</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function WritePrompt({ onWrite }) {
  const [text, setText] = useState('');
  const refusal = promptRefusal(text);
  return (
    <Card padding="lg" className="mb-4">
      <form onSubmit={(e) => { e.preventDefault(); if (!refusal) onWrite(text.trim()); }}>
        <Field label="Your prompt" htmlFor="anidodge-prompt" className="mb-3">
          <Input
            id="anidodge-prompt"
            value={text}
            maxLength={PROMPT_MAX}
            placeholder="e.g. Anime with a talking cat"
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        <p className="mb-3 text-sm text-fg-helper">
          Narrow it a little each round. The table rules on every answer to a prompt you write.
        </p>
        <Button type="submit" variant="primary" size="lg" fullWidth disabled={Boolean(refusal)}>Use this prompt</Button>
      </form>
    </Card>
  );
}
