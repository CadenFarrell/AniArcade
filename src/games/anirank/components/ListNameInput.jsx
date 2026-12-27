import { nameIdea } from '../listNames';
import { Input } from '../../../shared/ui';

// The name box of a new list: one suggestion in grey, finishing what is typed,
// and Tab takes it. It was a dropdown of four for a day, which was a lot of
// screen for a name (Caden, 2026-12-27).
//
// The grey letters lie over the box behind an invisible copy of the typed ones,
// so they start where those end. An empty box shows them as its placeholder.
export default function ListNameInput({ id, value, onChange, onEnter, ideas }) {
  const idea = nameIdea({ ...ideas, typed: value });

  const onKeyDown = (e) => {
    if (e.key === 'Enter') onEnter();
    // Only while there is something to take, so the next Tab moves on as usual.
    if (e.key === 'Tab' && !e.shiftKey && idea) {
      e.preventDefault();
      onChange(idea);
    }
  };

  return (
    <div className="relative">
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        maxLength={ideas.max}
        placeholder={idea ?? ''}
        autoFocus
        autoComplete="off"
        // Room for the Tab button.
        style={{ paddingRight: 72 }}
      />
      {idea && value && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden px-4 py-3"
          // The box's own hairline, so the two lines of text sit on each other.
          style={{ whiteSpace: 'pre', border: '1px solid transparent', right: 64 }}
        >
          <span className="invisible">{value}</span>
          <span className="text-fg-subtle">{idea.slice(value.length)}</span>
        </span>
      )}
      {idea && (
        // Says what the key does, and is the way to take it on a phone, which
        // has no Tab. Not a Tab stop itself: Tab has already taken the name.
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Use the name “${idea}”`}
          // Or the press takes focus, and a phone's keyboard, from the box.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChange(idea)}
          className="focus-pop absolute right-2 rounded-md border border-line bg-surface-2 px-2 py-0.5
            font-display text-sm font-bold text-fg-helper hover:text-fg-strong"
          style={{ top: '50%', transform: 'translateY(-50%)', minHeight: 32 }}
        >
          Tab
        </button>
      )}
    </div>
  );
}
