import { useEffect, useState } from 'react';
import { suggestTitles } from './titleMatch';
import { SEASON_MAX, seasonLabel } from './rules';
import { Button } from '../ui';
import Combobox from '../ui/Combobox';

// The title entry field, shared by both modes. Owns its own draft text so the
// round state only ever sees a submitted answer.
//
// The typeahead shell is shared/ui/Combobox — keyboard handling, the highlight,
// and the ARIA combobox roles this file used to be missing. Combobox's own
// header named this component as one of the three hand-rolled copies it was
// extracted to replace; this was the first converted and AniGuess's two followed
// later, so for a release the arcade did answer to two different keyboards
// depending on which game you were in. Ranking stays here, as it does for
// AniGuess: this one ranks titles.
//
// `masked` is for pass-and-play, where the rest of the table is looking at the
// same screen: the text is hidden AND the suggestion list is suppressed, since a
// dropdown of candidate titles next to a hidden field would leak the answer to
// everyone watching. isCorrectTitleGuess is generous enough (4+ character
// fragments, token subsets, either the list title or the romaji name) that
// typing without autocomplete still works.
//
// `seasonMode` (AniFrame) adds the season buttons, and the season goes to
// onSubmit beside the text. The same six for every show, so they say nothing
// about how many this one has.
const SEASONS = Array.from({ length: SEASON_MAX }, (_, i) => i + 1);

export default function GuessInput({
  questions,
  masked = false,
  placeholder = 'Which anime is this?',
  submitLabel = 'Guess',
  skipLabel,
  disabled = false,
  seasonMode = 'off',
  onSubmit,
  onSkip,
}) {
  const [guess, setGuess] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [season, setSeason] = useState(null);
  const needsSeason = seasonMode === 'required' && season == null;

  // Splitting some nine hundred titles into their abbreviations is done once
  // per title and kept; done here, it is not the first letter typed that waits.
  useEffect(() => {
    if (masked) return undefined;
    const id = setTimeout(() => suggestTitles(questions, 'zz'), 0);
    return () => clearTimeout(id);
  }, [questions, masked]);

  const updateGuess = (value) => {
    setGuess(value);
    setSuggestions(masked ? [] : suggestTitles(questions, value));
  };

  const submit = () => {
    if (!guess.trim() || disabled || needsSeason) return;
    setSuggestions([]);
    if (seasonMode === 'off') onSubmit(guess);
    else onSubmit(guess, season);
  };

  return (
    <div>
      <Combobox
        value={guess}
        onChange={updateGuess}
        suggestions={suggestions}
        onSelect={(s) => { setGuess(s.title); setSuggestions([]); }}
        onSubmit={submit}
        optionKey={(s) => s.title}
        renderOption={(s) => (
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-fg-strong">{s.title}</p>
            {s.alt && s.alt !== s.title && (
              <p className="truncate text-sm text-fg-subtle">{s.alt}</p>
            )}
          </div>
        )}
        type={masked ? 'password' : 'text'}
        placeholder={placeholder}
        ariaLabel={placeholder}
        autoFocus
        className="mb-3"
      />

      {seasonMode !== 'off' && (
        <div className="mb-3" role="group" aria-label="Season">
          <p className="mb-1.5 text-sm text-fg-helper">
            {seasonMode === 'required' ? 'Which season? You need it to score.' : 'Which season? It’s worth a bonus.'}
          </p>
          <div className="flex gap-2">
            {SEASONS.map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`Season ${seasonLabel(n)}`}
                aria-pressed={season === n}
                disabled={disabled}
                onClick={() => setSeason((s) => (s === n ? null : n))}
                className={`focus-pop min-h-11 flex-1 rounded-pop-sm border font-display text-lg font-bold ${
                  season === n ? 'border-ink bg-ink text-paper' : 'border-ink bg-surface text-fg-strong hover:bg-wash'}`}
              >
                {seasonLabel(n)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-3">
        {onSkip && (
          <Button
            variant="neutral"
            size="lg"
            disabled={disabled}
            onClick={() => { setSuggestions([]); onSkip(); }}
          >
            {skipLabel || 'Skip'}
          </Button>
        )}
        <Button
          variant="primary"
          size="lg"
          fullWidth
          onClick={submit}
          disabled={disabled || !guess.trim() || needsSeason}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
