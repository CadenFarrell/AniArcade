import { createContext, forwardRef, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useProfileStore } from '../context/profileContext';
import { portraitFor, portraitsFor } from '../utils/portrait';
import { soloGamesLine } from '../utils/soloGames';
import { Badge, Button, Card, Icon } from '../ui';
import Portrait from './Portrait';
import { chooseFaceItem, removeItem } from './slotItems';
import PortraitPicker from './PortraitPicker';

// The table's portraits, assigned once for the whole roster so no two slots
// wear the same face (portraitsFor). A PlayerSlot outside a PlayerSlots — or
// one whose player was not passed in `players` — falls back to its own best.
const PortraitContext = createContext(null);

// The seated players as a character-select screen: a card per player wearing
// a character from THEIR OWN list (the one they chose, else their best-known
// one, so the face is the same every time they sit down, and never the same
// face as anyone else at the table — see portraitsFor), their name in display
// caps, and their badges.
//
// It replaced a list of rows that was the same in every game and looked like a
// form. Everything a row could do a slot still does, under the same accessible
// names — "Remove <name>", "Import <name>'s list", "Choose <name>'s
// character", "Add player" — which the playtest bots and the component tests
// find them by.
//
// Shared by every local setup screen and, through Lobby.jsx's PlayerRoster,
// every online lobby.
//
// The layout was settled with Caden (2026-12-01), after two tries that each
// lost something: square slots two across scrolled (four players and an Add
// seat were ~600px of a phone before the first setting), and three across
// made the faces small and piled the import, remove and "Change" chips on top
// of them. So: two across with a WIDE face (3:2, cropped high, where the face
// is), "Add player" as a button in the card's heading rather than a seat of
// its own, and every per-player control behind a tap on the face or
// the name under it.

/**
 * The grid. `title` and `count` make it the Players card; `players` (the seated
 * roster, in seat order) is what the portraits are shared out across. `onAdd`
 * puts the "Add player" button in the heading (local setup screens only — a
 * lobby is joined, not added to).
 */
export function PlayerSlots({ title = 'Players', count, players, children, footer, onAdd, addDisabled = false }) {
  const portraits = useMemo(() => portraitsFor(players ?? []), [players]);
  return (
    <PortraitContext.Provider value={portraits}>
      <Card
        title={count == null ? title : `${title} (${count})`}
        action={onAdd && (
          <Button variant="secondary" size="sm" onClick={onAdd} disabled={addDisabled}>
            <span aria-hidden="true" className="mr-1">+</span>Add player
          </Button>
        )}
        padding="lg"
        className="mb-6"
      >
        <div className="grid grid-cols-2 gap-3">{children}</div>
        {footer}
      </Card>
    </PortraitContext.Provider>
  );
}

/**
 * One seated player. `menu` is what a tap on the face or name offers — a list of
 * `{ text, label, onClick, tone }`, `text` on screen and `label` the button's
 * accessible name ("Remove Mia"). One item and the face and name ARE that
 * button (an online lobby's own seat, which can only choose its character); two
 * or more and they open the options over the slot. `corner` is a mark for the
 * face's top left that SAYS something rather than doing it (the host's crown, AniGuess's
 * drag handle); `badges` sit under the name. `dim` greys a player who has left
 * a room — kept, not dropped, so the host can see who went.
 *
 * A slot whose chosen character went to someone seated earlier says who has it
 * (`takenBy`, from portraitsFor); without that the choice looks like it failed
 * to save.
 *
 * forwardRef + rest props so AniGuess can hand it dnd-kit's sortable ref,
 * style and listeners for drag-to-reorder.
 */
export const PlayerSlot = forwardRef(function PlayerSlot(
  { player, badges, menu, corner, dim = false, className = '', ...rest },
  ref,
) {
  const shared = useContext(PortraitContext);
  const portrait = shared?.has(player.id) ? shared.get(player.id) : portraitFor(player);
  const takenBy = portrait?.takenBy;
  const items = (menu ?? []).filter(Boolean);
  const single = items.length === 1 ? items[0] : null;
  const [open, setOpen] = useState(false);
  const faceRef = useRef(null);
  const hasBadges = Boolean(badges) || takenBy != null;
  // Face and name together, because they are ONE target: the chevron beside the
  // name reads as the thing to press, and while only the face was the button,
  // pressing it did nothing. One button round both, not a second one on the
  // name, so Tab and a screen reader still meet each player once.
  const faceAndName = (
    <>
      <span
        aria-hidden="true"
        className="relative isolate block aspect-[3/2] w-full overflow-hidden border-b-2 border-ink bg-surface-2"
      >
        <Portrait portrait={portrait} name={player.name} />
      </span>
      <span className={`flex items-center gap-1 px-2.5 pt-2 ${hasBadges ? 'pb-1.5' : 'pb-2.5'}`}>
        <span className="min-w-0 flex-1 truncate font-display text-lg font-bold uppercase leading-none tracking-wide text-fg-strong">
          {player.name}
        </span>
        {/* The hint that the card opens, kept off the face so nothing covers it. */}
        {items.length > 0 && (
          <span aria-hidden="true" className="shrink-0 text-sm text-fg-icon group-hover:text-fg-strong">
            <Icon name="chevron" />
          </span>
        )}
      </span>
    </>
  );

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) faceRef.current?.focus();
  };

  return (
    <div
      ref={ref}
      {...rest}
      className={`relative flex flex-col overflow-hidden border-2 border-ink bg-surface shadow-pop-sm
        ${dim ? 'opacity-40' : ''} ${className}`}
    >
      {items.length ? (
        // An INSET ring: the slot clips its overflow, so focus-pop's offset
        // ring would be cut off by the very card it is meant to mark. Drawn on
        // ::after, over the content, or the face would cover its top half.
        <button
          ref={faceRef}
          type="button"
          onClick={single ? single.onClick : () => setOpen(true)}
          disabled={single?.disabled}
          aria-label={single ? single.label : `Options for ${player.name}`}
          aria-expanded={single ? undefined : open}
          title={single ? single.text : 'Options'}
          className="group relative block w-full text-left outline-none after:pointer-events-none after:absolute
            after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-inset focus-visible:after:ring-focus"
        >
          {faceAndName}
        </button>
      ) : (
        <div>{faceAndName}</div>
      )}
      {corner && <div className="absolute top-1.5 left-1.5">{corner}</div>}
      {hasBadges && (
        <span className="flex flex-wrap gap-1 px-2.5 pb-2.5">
          {badges}
          {takenBy != null && <Badge tone="amber">Taken by {takenBy || 'someone'}</Badge>}
        </span>
      )}
      {open && !single && <SlotMenu player={player} items={items} onClose={close} />}
    </div>
  );
});

/**
 * The face's options, laid over the whole slot like the back of a card: a
 * column of buttons, then Close. Inside the slot rather than a popover, so it
 * needs no positioning, never leaves the screen at the edge of the grid, and
 * cannot end up under a top-bar portal. A disclosure, not role="menu": a
 * column of ordinary buttons Tab reaches, with no arrow-key contract to keep.
 * Escape and a press anywhere outside it close it.
 */
function SlotMenu({ player, items, onClose }) {
  const id = useId();
  const panelRef = useRef(null);
  useEffect(() => {
    // Into the menu, so a keyboard user lands on its first option (Tab then
    // walks it); an effect, not autoFocus, which jsx-a11y rightly flags.
    panelRef.current?.querySelector('button')?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(true); };
    const onDown = (e) => { if (!panelRef.current?.contains(e.target)) onClose(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [onClose]);

  return (
    <div
      ref={panelRef}
      id={id}
      role="group"
      aria-label={`${player.name}'s options`}
      className="absolute inset-0 z-10 flex flex-col gap-1.5 bg-surface p-2"
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          aria-label={item.label}
          disabled={item.disabled}
          onClick={() => { onClose(false); item.onClick(); }}
          className={`focus-pop flex min-h-9 w-full items-center gap-2 border-2 border-ink bg-surface px-2 text-left
            font-display text-xs font-bold uppercase tracking-wide hover:bg-surface-2 disabled:opacity-40
            ${item.tone === 'danger' ? 'text-pop-red' : 'text-fg-strong'}`}
        >
          {item.icon && <Icon name={item.icon} />}
          {item.text}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onClose(true)}
        className="focus-pop mt-auto min-h-8 w-full font-display text-xs font-bold uppercase tracking-wide text-fg-subtle
          hover:text-fg-strong"
      >
        Close
      </button>
    </div>
  );
}

const showsBadge = (p) => {
  const shows = (p.animeList || []).length;
  return <Badge tone={shows ? 'lime' : 'amber'}>{shows ? `${shows} shows` : 'No list'}</Badge>;
};

/**
 * A local setup screen's whole roster: every seated player as a slot, and the
 * Add player button in its heading. The same in every couch game (main profile
 * seated — the games that need a crowd seat the couch too, hooks/useAutoSeat.js
 * — the picker adds the rest, the face's options import into a seated player,
 * choose their character or remove them), so it is one component rather than
 * a copy of the row markup per game, which used to drift.
 *
 * `onImport` is optional — AniTag reads nobody's list, so it offers no import
 * and passes `badgeFor={null}` for no list badge either.
 *
 * `minPlayers`, from a game that needs a crowd: with one player seated, the
 * roster names the games that play solo (utils/soloGames.js), so a new player
 * alone with the arcade is pointed somewhere instead of at "Needs 3 players".
 */
export function LocalRoster({
  players, activeId, onAdd, onRemove, onImport, onUpdate, disabled = false, badgeFor = showsBadge,
  minPlayers = 1,
}) {
  // Whose character is being chosen. Any seat, not just yours: every profile
  // at a couch game is saved on this device.
  const [choosing, setChoosing] = useState(null);
  const { saveProfile } = useProfileStore();
  return (
    <>
      <PlayerSlots
        count={players.length}
        players={players}
        onAdd={onAdd}
        addDisabled={disabled}
        footer={players.length === 0 ? (
          <p className="mt-3 text-sm text-fg-subtle">
            Nobody seated yet — press Add player above. Profiles and anime lists are
            shared with every game.
          </p>
        ) : players.length === 1 && minPlayers > 1 && (
          <p className="mt-3 text-sm text-fg-subtle">{soloGamesLine()}</p>
        )}
      >
        {players.map((p) => (
          <PlayerSlot
            key={p.id}
            player={p}
            menu={disabled ? null : [
              onUpdate && chooseFaceItem(p, () => setChoosing(p)),
              onImport && { text: 'Import list', label: `Import ${p.name}'s list`, icon: 'link', onClick: () => onImport(p) },
              removeItem(p, () => onRemove(p.id)),
            ]}
            badges={(
              <>
                {p.id === activeId && <Badge tone="purple">You</Badge>}
                {badgeFor?.(p)}
              </>
            )}
          />
        ))}
      </PlayerSlots>
      {choosing && (
        <PortraitPicker
          profile={choosing}
          onClose={() => setChoosing(null)}
          // Saved through the store so every screen holding the profile sees it,
          // then handed back so the setup screen swaps its seated COPY — that
          // copy is what Start passes into the game.
          onSave={(next) => { saveProfile(next); onUpdate(next); }}
        />
      )}
    </>
  );
}
