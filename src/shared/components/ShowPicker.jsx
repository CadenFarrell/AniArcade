import { useId, useMemo, useState } from 'react';
import { Button, Checkbox, Input, Modal } from '../ui';
import { useReadOnly } from '../context/readOnlyContext';
import SettingHelp from './SettingHelp';
import { cleanShowsOff, countOn, tableShows } from '../utils/showFilter';

/**
 * "Which shows are in play" — one row in every list-dealing game's settings
 * card, and the checklist it opens. The pick is the game's `showsOff` pref
 * (shared/utils/showFilter.js has the why of every rule here): every show
 * starts ticked, a tick off leaves that show out of the deal, and a show
 * imported later arrives ticked.
 *
 * `players` are the table the rows are built from — the seated players
 * locally, the active ones in a lobby. A switched-off show nobody at THIS table
 * has stays off in the stored pick (it is not on screen to switch back on, and
 * dropping it would forget a choice the moment one player stood up); Select all
 * and Clear act on the rows in view, so a filter can tick or untick a set.
 *
 * `onlyShows` is the game's "shared" setting reaching the list (settled with
 * Caden 2026-11-29): with it on, the keys of the shows the game's own pool can
 * still deal (`showKeysOf` / `showsWithCharacters` over that pool), and the
 * list holds only those; null when the setting is off. Before it, the list
 * showed every show on anyone's list, all ticked, under a shared setting that
 * would never deal most of them — a tick that did nothing, and a summary
 * counting shows that could not come up. Each game passes its own pool rather
 * than this file re-deriving "shared", because the games mean different things
 * by it (on EVERY list for AniTune and AniFake, on one other list for
 * AniGuess, a character rather than a show for AniPeek). A pick on a show the
 * setting hides is kept, like one on a show nobody seated has: turning the
 * setting off brings it back as it was.
 *
 * `shared` draws that setting's own switch INSIDE this block — `{ label,
 * checked, onChange(bool), help, more }`, the card's own words — and again at
 * the top of the checklist, so flipping it there changes the list in view.
 * The two stay two settings underneath (a pick is a fixed list of shows;
 * "shared" is worked out from whoever is seated, and in the character games
 * it is a rule about characters no show tick could say), but on screen they
 * are one Shows block (Caden, 2026-11-30): apart, a table could not tell which
 * of them had emptied its pool. A card whose picker is hidden for a mode
 * (AniRank's tier lists) draws `SharedSwitch` on its own.
 *
 * `disabled` (a lobby guest): the summary and the switch are shown, nothing
 * can be changed and the checklist does not open. A guest reading the host's card
 * can still open the names of what was left out, to ask for one back.
 *
 * Reports through the card's one `onChange(next)`, the whole new list.
 */
export default function ShowPicker({
  players, showsOff, onChange, onlyShows = null, shared = null, disabled: locked = false, className = 'mb-5',
}) {
  const readOnly = useReadOnly();
  const disabled = locked || readOnly;
  const [open, setOpen] = useState(false);
  const everyRow = useMemo(() => tableShows(players), [players]);
  const limited = Array.isArray(onlyShows);
  const onlyKey = limited ? [...onlyShows].sort().join('|') : null;
  // Keyed on the joined keys, not the array: every card builds it afresh each
  // render, and the list should not be refiltered for an equal one.
  const rows = useMemo(() => {
    if (onlyKey === null) return everyRow;
    const keep = new Set(onlyKey ? onlyKey.split('|') : []);
    return everyRow.filter((r) => keep.has(r.key));
  }, [everyRow, onlyKey]);
  const off = cleanShowsOff(showsOff);
  const on = countOn(rows, off);
  const total = rows.length;
  const noun = limited ? 'shared show' : 'show';

  const leftOut = readOnly ? rows.filter((r) => off.includes(r.key)) : [];

  const summary = everyRow.length === 0
    ? 'Add a player with a list to choose from their shows.'
    : total === 0 ? `No shared shows at this table. Untick “${shared?.label ?? 'the shared setting'}” to choose from every show.`
      : on === total ? `All ${total} ${noun}${total === 1 ? '' : 's'}${limited ? '' : " on this table's lists"}.`
        : on === 0 ? `Every ${noun} is switched off. Tick at least one.`
          : `${on} of ${total} ${noun}s.`;

  return (
    <div className={readOnly ? (shared ? '' : 'setting') : className}>
      {shared && (
        <>
          {!readOnly && <p className="mb-2 text-lg text-fg-strong">Shows</p>}
          <SharedSwitch shared={shared} disabled={disabled} />
        </>
      )}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          {!shared && <p className="text-lg text-fg-strong">Shows</p>}
          <p className="text-sm text-fg-helper">{summary}</p>
        </div>
        {!disabled && (
          <Button size="sm" variant="secondary" disabled={total === 0} onClick={() => setOpen(true)}>
            Choose shows
          </Button>
        )}
      </div>
      {leftOut.length > 0 && (
        <details>
          <summary className="focus-pop cursor-pointer text-sm font-bold text-fg-body hover:text-fg-strong">
            Shows left out ({leftOut.length})
          </summary>
          <p className="mt-1 text-sm text-fg-helper">{leftOut.map((r) => r.title).join(', ')}</p>
        </details>
      )}
      {open && !disabled && (
        <ShowChecklist
          rows={rows}
          off={off}
          limited={limited}
          shared={shared}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

/**
 * A game's "shared" switch, drawn the one way: in the Shows block with its
 * note, in the checklist without (`compact`), and alone where a mode hides the
 * picker.
 */
export function SharedSwitch({ shared, disabled = false, compact = false, className = '' }) {
  return (
    <div className={className}>
      <Checkbox
        label={shared.label}
        checked={shared.checked}
        disabled={disabled}
        onChange={(e) => shared.onChange(e.target.checked)}
        className={compact ? 'mb-3' : 'mb-2'}
      />
      {!compact && shared.help && (
        <SettingHelp indent className="mb-3" more={shared.more}>{shared.help}</SettingHelp>
      )}
    </div>
  );
}

function ShowChecklist({ rows, off, limited, shared, onChange, onClose }) {
  const headingId = useId();
  const [filter, setFilter] = useState('');
  const offSet = new Set(off);
  const needle = filter.trim().toLowerCase();
  const visible = needle
    ? rows.filter((r) => r.title.toLowerCase().includes(needle) || r.owners.some((o) => o.toLowerCase().includes(needle)))
    : rows;
  const on = countOn(rows, off);

  const toggle = (key) => {
    onChange(offSet.has(key) ? off.filter((k) => k !== key) : [...off, key]);
  };
  // In view only, so "filter to Gundam, Clear" switches off just the Gundams.
  const selectAll = () => {
    const shown = new Set(visible.map((r) => r.key));
    onChange(off.filter((k) => !shown.has(k)));
  };
  const clearAll = () => {
    onChange(cleanShowsOff([...off, ...visible.map((r) => r.key)]));
  };

  return (
    <Modal onClose={onClose} width="lg" labelledBy={headingId}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id={headingId} className="font-display text-2xl font-extrabold text-fg-strong">
          Shows in play
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="focus-pop -mr-2 grid h-11 w-11 flex-shrink-0 place-items-center rounded-pop-sm text-xl font-black
            text-fg-icon hover:text-fg-strong"
        >
          ✕
        </button>
      </div>
      <p className="mb-4 text-sm text-fg-helper">
        Untick a show to leave it out of this game.
        {limited && ` “${shared?.label ?? 'The shared setting'}” is on, so only shared shows are listed.`}
      </p>
      {shared && <SharedSwitch shared={shared} compact />}

      <Input
        type="text"
        autoComplete="off" autoCorrect="off" spellCheck={false}
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="Filter by show or player…"
        aria-label="Filter shows"
        className="mb-3"
      />

      <div className="mb-2 flex items-center gap-3">
        <button
          type="button"
          onClick={selectAll}
          className="focus-pop rounded-pop-sm text-sm text-fg-body hover:text-fg-strong"
        >
          Select all
        </button>
        <button
          type="button"
          onClick={clearAll}
          className="focus-pop rounded-pop-sm text-sm text-fg-body hover:text-fg-strong"
        >
          Clear
        </button>
        <span className="ml-auto text-sm text-fg-subtle" aria-live="polite">{on} of {rows.length} on</span>
      </div>

      <ul className="mb-4 max-h-[55dvh] space-y-2 overflow-y-auto pr-1">
        {visible.map((row) => (
          <li key={row.key}>
            <label
              className="flex cursor-pointer items-center gap-3 rounded-pop-sm border-2 border-line bg-surface-2 p-2"
            >
              <input
                type="checkbox"
                checked={!offSet.has(row.key)}
                onChange={() => toggle(row.key)}
                className="h-5 w-5 flex-shrink-0 accent-pop-lime"
              />
              {row.imageUrl ? (
                <img src={row.imageUrl} alt="" loading="lazy" className="h-12 w-9 flex-shrink-0 rounded object-cover" />
              ) : (
                <div className="h-12 w-9 flex-shrink-0 rounded bg-wash" aria-hidden="true" />
              )}
              <span className="min-w-0">
                <span className={`block truncate font-bold ${offSet.has(row.key) ? 'text-fg-subtle' : 'text-fg-strong'}`}>
                  {row.title}
                </span>
                <span className="block truncate text-xs text-fg-subtle">{row.owners.join(', ')}</span>
              </span>
            </label>
          </li>
        ))}
        {visible.length === 0 && (
          <li className="py-6 text-center text-sm text-fg-subtle">No show matches “{filter}”.</li>
        )}
      </ul>

      <Button variant="primary" className="w-full" onClick={onClose}>Done</Button>
    </Modal>
  );
}
