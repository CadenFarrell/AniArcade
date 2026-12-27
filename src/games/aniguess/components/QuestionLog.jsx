import { useState } from 'react';
import PlayerFace from '../../../shared/components/PlayerFace';
import { Card, Icon, Mark } from '../../../shared/ui';

// The running history of a turn. Was pasted verbatim into GameScreen,
// OnlineGameScreen and OnlineAnswererView — three copies that had already
// drifted (only the local one rendered 'timer' entries at all).
//
// Numbered, with each answer as a stamped mark rather than a coloured word:
// "— No" in red sat beside the brand's own red with nothing but hue to tell
// them apart, and lime/red is the pair a red-green colour-blind player cannot
// separate. The ✓/✗ shape carries it now; the colour only agrees.
//
// The log is newest first, so it counts down: the first question stays 1.
//
// `player` puts whose list it is on it, as their face: the answering screen has
// two of these and a heading alone did not tell them apart (Caden, 2026-12-26).
// `fold` starts it as one closed bar, for the list that is not about this turn.
export default function QuestionLog({ title, entries = [], player = null, fold = false, className = '' }) {
  const [open, setOpen] = useState(false);
  const heading = player ? (
    <span className="flex items-center gap-2"><PlayerFace player={player} size="sm" />{title}</span>
  ) : title;

  if (fold) {
    return (
      <div className={`card-pop ${className}`}>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="focus-pop flex w-full items-center justify-between gap-3 rounded-pop p-4 font-display text-lg font-bold text-fg-strong"
        >
          {heading}
          <Icon name="chevron" className={`transition-transform ${open ? 'rotate-90' : ''}`} />
        </button>
        {open && <div className="max-h-72 overflow-y-auto px-4 pb-4"><Entries entries={entries} /></div>}
      </div>
    );
  }
  return (
    <Card title={heading} padding="sm" className={`max-h-72 overflow-y-auto ${className}`}>
      <Entries entries={entries} />
    </Card>
  );
}

function Entries({ entries }) {
  return (
    <>
      {entries.length === 0 ? (
        <p className="text-center text-base text-fg-subtle">No questions yet</p>
      ) : (
        <ol>
          {entries.map((entry, i) => (
            <li key={entry.id} className="flex items-start gap-3 border-b border-line-soft py-2 last:border-0">
              <span className="w-7 shrink-0 pt-0.5 font-display text-xs font-bold tabular-nums text-fg-subtle">
                {entries.length - i}
              </span>
              <span className="min-w-0 flex-1 text-base text-fg-strong">
                {entry.type === 'question' && entry.text}
                {entry.type === 'guess' && (
                  <>
                    <Icon name={entry.correct ? 'target' : 'miss'} /> {entry.text}
                  </>
                )}
                {entry.type === 'timer' && (
                  <span className="text-pop-amber"><Icon name="clock" /> {entry.text}</span>
                )}
              </span>
              {entry.type === 'question' && entry.answer && (
                <Mark yes={entry.answer === 'Yes'} label={entry.answer} />
              )}
              {entry.type === 'guess' && <Mark yes={entry.correct} label={entry.correct ? 'Right' : 'Wrong'} />}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
