import { useMemo, useState } from 'react';
import { DndContext, DragOverlay, useDroppable } from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy } from '@dnd-kit/sortable';
import {
  MAX_ROWS, RANKED_ROW_ID, addRow, clearRow, cutoffs, fillRow, isUntiered, moveCard, moveCutoff,
  moveInRanking, moveRow, normalizeList, placedIds, removeRow, renameRow, rowOf, setFormat, trayCards,
} from '../tiers';
import { boardLine } from '../modeSummary';
import { tierTone } from '../utils/tierTone';
import { zoneId } from '../utils/tierDrop';
import { useBoardFit } from '../hooks/useBoardFit';
import { useCutoffDrag } from '../hooks/useCutoffDrag';
import { useTierDrag } from '../hooks/useTierDrag';
import CutoffLine from './CutoffLine';
import { SortableTile, Tile } from './TierTile';
import TierTray from './TierTray';
import { Badge, Banner, Button, Card, GhostButton, Icon, Input, Screen } from '../../../shared/ui';
import { BACK } from '../../../shared/hooks/useBrowserBack';
import './TierBoard.css';

// The tier list builder, and its two views of one list: Tiers draws the rows,
// Ranking draws every card in one numbered column. A card shows no letter there:
// its tier follows from its number and the lines between tiers, which can be
// dragged (CutoffLine) and are only the sizes of the rows (../tiers.js). The toggle keeps the rows, so it needs no warning.
//
// TWO GESTURES, ONE MUTATOR. Every tap and every drag ends in tiers.moveCard or
// moveInRanking with a row and an index, which is what stops the two from
// drifting the way a second implementation always does.
//
//   drag  the main way, tuned for a mouse (Caden, 2026-12-26). Cards slide
//         apart where the card will land; hooks/useTierDrag.js. A finger holds
//         a card for a moment to lift it, so a swipe still scrolls.
//   tap   the quiet backup: tap a card, then tap where it goes. A tap on a card
//         means the same as a drop on it.
//
// DRAG IS DELIBERATELY POINTER-ONLY. dnd-kit's KeyboardSensor activates on
// Space/Enter, which is the same keypress that fires a button's click — so
// wiring it to these tiles would make one key mean both "pick up" and "hold".
// The keyboard path is the tap path instead, and it is complete: every tile is a
// real <button>, and so is every row's letter while a card is held.

// Space, Enter and Tab reach the tap path, so dnd-kit's own spoken instructions
// ("press space to pick up, arrow keys to move") would describe nothing here.
const SPOKEN = {
  screenReaderInstructions: { draggable: 'Press Enter to hold this card, then choose where it goes.' },
};

const lanesOf = (list) => (list.format === 'ranked'
  ? [{ id: RANKED_ROW_ID, label: '', cards: placedIds(list) }]
  : list.rows);

const reducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** What to do in this view. */
function helpLine(list) {
  if (list.format !== 'ranked') return 'Drag a card to where you want it. The order inside a row only counts in Ranking.';
  if (list.hideLines && !isUntiered(list)) return 'Drag a card to its place.';
  return isUntiered(list)
    ? 'Drag a card to its place. Tiers splits your list into even rows, and then you can change them.'
    : 'Drag a card to its place. Drag a line to change where a tier ends.';
}

export default function TierBoard({
  list, cards, axis, dropped = 0, saveError, onChange, onBack, onCompare, canCompare,
}) {
  // The card being held by a TAP. Drag state is dnd-kit's and lives separately —
  // they are two different gestures and sharing one variable made a drag look
  // like a held card once it ended.
  const [heldId, setHeldId] = useState(null);
  const [editRows, setEditRows] = useState(false);

  const apply = (next) => { if (next !== list) onChange(next); };
  const ranked = list.format === 'ranked';

  // `shown` is the list with the card in the air already where it would land.
  const { shown: dragged, draggingId, board, dndProps } = useTierDrag({
    list, ranked, onStart: () => setHeldId(null), onDrop: apply,
  });
  // One hand, so a card and a line are never in the air together.
  const cut = useCutoffDrag({ list, board, onDrop: apply });
  const shown = draggingId ? dragged : cut.shown;
  useBoardFit({ board, list, ranked, editing: editRows });

  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const tray = useMemo(() => trayCards(shown, cards), [shown, cards]);
  const placed = placedIds(list).length;
  const lanes = lanesOf(shown);
  const held = heldId ? byId.get(heldId) : null;

  // The lines between tiers: after how many cards each one goes.
  const hasLines = ranked && !isUntiered(list) && placed > 0;
  const lines = ranked && !list.hideLines && !isUntiered(shown) && placedIds(shown).length
    ? cutoffs(shown).map((end, i) => ({
      end, label: shown.rows[i].label, tone: tierTone(i, shown.rows.length),
    }))
    : [];
  const linesAt = (end) => lines.flatMap((line, i) => (line.end !== end ? [] : [
    <CutoffLine
      key={`cutoff:${i}`}
      {...line}
      total={placedIds(shown).length}
      grabbed={cut.grabbed === i}
      onGrab={(e) => cut.grab(e, i, line.end)}
      onMove={(to) => apply(moveCutoff(list, i, to))}
    />,
  ]));

  const showAs = (format) => {
    setEditRows(false);
    apply(setFormat(list, format));
  };

  const place = (rowId, index = null) => {
    if (!held) return;
    apply(ranked && rowId != null ? moveInRanking(list, heldId, index) : moveCard(list, heldId, rowId, index));
    setHeldId(null);
  };

  // A tap on a placed card: put down what is held, in that card's place, or
  // pick this one up. The same place a drop on it would take.
  const tapPlaced = (row, cardId) => {
    if (!held || heldId === cardId) setHeldId(held ? null : cardId);
    else place(row.id, row.cards.indexOf(cardId));
  };
  // The strip has no places in it, so a tap there only ever picks up.
  const tapTray = (cardId) => setHeldId((prev) => (prev === cardId ? null : cardId));

  return (
    <DndContext accessibility={SPOKEN} {...dndProps}>
      <Screen width="lg" className="tier-page">
        {/* One line on a computer: every line up here is a smaller card below. */}
        <header className="tier-head">
          <GhostButton back={BACK.STEP} onClick={onBack} className="rounded-md bg-canvas">← Saved lists</GhostButton>
          <h1 className="truncate font-display text-2xl font-black text-fg-strong">{list.name || 'Untitled list'}</h1>
          <Badge tone={placed === cards.length ? 'lime' : 'amber'}>
            {placed} / {cards.length} placed
          </Badge>
          <div role="group" aria-label="Show as" className="tier-views">
            <ViewButton active={!ranked} onClick={() => showAs('tiers')}>Tiers</ViewButton>
            <ViewButton active={ranked} onClick={() => showAs('ranked')}>Ranking</ViewButton>
          </div>
          {!ranked && (
            <Button
              variant="neutral"
              size="sm"
              aria-pressed={editRows}
              onClick={() => setEditRows((v) => !v)}
            >
              {editRows ? 'Done editing' : 'Edit rows'}
            </Button>
          )}
          {hasLines && (
            <Button
              variant="neutral"
              size="sm"
              onClick={() => apply(normalizeList({ ...list, hideLines: !list.hideLines }))}
            >
              {list.hideLines ? 'Show tier lines' : 'Hide tier lines'}
            </Button>
          )}
          {canCompare && (
            <Button variant="secondary" size="sm" onClick={onCompare}>Compare</Button>
          )}
        </header>

        {saveError && <Banner tone="danger" className="mb-4">{saveError}</Banner>}

        {/* A saved list outlives the profile it was built from. Say what went
            rather than shrinking by three cards in silence. */}
        {dropped > 0 && (
          <Banner tone="warning" className="mb-4">
            {dropped} {dropped === 1 ? 'entry is' : 'entries are'} no longer on the list this was
            built from, so {dropped === 1 ? 'it has' : 'they have'} been removed.
          </Banner>
        )}

        <p className="tier-hold text-sm text-fg-helper">Hold a card for a moment to pick it up.</p>
        <div className="tier-help text-sm text-fg-helper">
          <p>{boardLine({ axis, items: list.items, ranked })}</p>
          <p>{helpLine(list)}</p>
        </div>

        <Card padding="sm">
          <div ref={board}>
            {lanes.map((row, i) => (
              <TierRow
                key={row.id}
                row={row}
                index={i}
                count={lanes.length}
                ranked={ranked}
                linesAt={linesAt}
                byId={byId}
                heldId={heldId}
                draggingId={draggingId}
                editing={editRows}
                onTile={(cardId) => tapPlaced(row, cardId)}
                onZone={() => place(row.id)}
                onEject={(cardId) => apply(moveCard(list, cardId, null))}
                onRename={(label) => apply(renameRow(list, row.id, label))}
                onMove={(delta) => apply(moveRow(list, row.id, delta))}
                onRemove={() => apply(removeRow(list, row.id))}
                onClear={() => apply(clearRow(list, row.id))}
                onFill={() => apply(fillRow(list, row.id, cards))}
                canRemove={list.rows.length > 1}
              />
            ))}
          </div>

          {editRows && !ranked && list.rows.length < MAX_ROWS && (
            <div className="pt-2">
              <Button variant="neutral" size="sm" fullWidth onClick={() => apply(addRow(list))}>
                ＋ Add a row
              </Button>
            </div>
          )}
        </Card>

        <div aria-hidden="true" className="tier-room" />
      </Screen>

      {/* Outside Screen, like every pinned bar: its page-turn clips what is in it. */}
      <TierTray
        cards={tray}
        held={held}
        heldPlaced={Boolean(held && rowOf(list, heldId))}
        draggingId={draggingId}
        onTile={tapTray}
        onPutBack={() => place(null)}
        onPutDown={() => setHeldId(null)}
      />

      {/* Without an overlay a tile dragged out of its row is clipped by the
          row it came from, so it vanishes exactly when you need to aim it.
          Presses go through it: it glides home for 250ms after a drop, and it
          swallowed a swipe, or a second grab, made on the card in that time. */}
      <DragOverlay dropAnimation={reducedMotion() ? null : undefined} style={{ pointerEvents: 'none' }}>
        {draggingId && byId.get(draggingId)
          ? <Tile card={byId.get(draggingId)} wide={ranked && Boolean(rowOf(list, draggingId))} dragging />
          : null}
      </DragOverlay>
    </DndContext>
  );
}

function ViewButton({ active, onClick, children }) {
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

// One lane. The letter is the row's identity and the lane is its drop target.
// While a card is held the letter is also the button that places it at the end
// of the row. That comes before editing: with the rename boxes left up, a card
// held in "Edit rows" had nowhere a keyboard could put it.
function TierRow({
  row, index, count, ranked, linesAt, byId, heldId, draggingId, editing,
  onTile, onZone, onEject, onRename, onMove, onRemove, onClear, onFill, canRemove,
}) {
  const { setNodeRef } = useDroppable({ id: zoneId(row.id) });
  const tone = tierTone(index, count);
  const letter = `grid h-full w-full min-h-14 place-items-center rounded-pop-sm border-2 ${tone.bg}`;
  const label = <span className={`font-display text-2xl font-black ${tone.text}`}>{row.label}</span>;
  const landing = draggingId && row.cards.includes(draggingId);

  return (
    <div className="tier-row border-b-2 border-line-soft last:border-b-0">
      <div className="flex items-stretch gap-2">
        {!ranked && (
          <div className="flex w-16 flex-shrink-0 flex-col gap-1">
            {editing && !heldId ? (
              // Uncontrolled on purpose. renameRow refuses to blank a label —
              // a row with no name has nothing to tap — so a controlled input
              // would snap back the moment you cleared it to retype.
              <Input
                defaultValue={row.label}
                onChange={(e) => onRename(e.target.value)}
                maxLength={4}
                aria-label={`Rename row ${row.label}`}
                className="h-11 w-full text-center font-display text-lg font-black"
              />
            ) : heldId ? (
              <button
                type="button"
                onClick={onZone}
                aria-label={`Place in ${row.label}`}
                className={`focus-pop border-pop-amber ${letter}`}
              >
                {label}
              </button>
            ) : (
              <div className={`border-ink ${letter}`}>{label}</div>
            )}
          </div>
        )}

        {/* The blank part of a row takes a held card too. Mouse and finger
            only: the row's letter is the same press for a keyboard. `relative`
            because useTierDrag measures the tiles from this box. */}
        {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
        <div
          ref={setNodeRef}
          data-lane={row.id}
          onClick={(e) => { if (heldId && !e.target.closest('button, [role=slider]')) onZone(); }}
          className={`tier-lane relative min-w-0 flex-1 rounded-pop-sm border-2 border-dashed transition-colors
            ${landing ? 'border-pop-amber bg-pop-amber/10' : 'border-line'}
            ${heldId ? 'cursor-pointer' : ''}`}
        >
          <SortableContext
            id={row.id}
            items={row.cards}
            // For the column too: it moves cards between PLACES, and the vertical
            // one shifts them by a card's height, straight across a line.
            strategy={rectSortingStrategy}
          >
            <div
              data-lane-cards
              className={ranked ? 'flex flex-col gap-1.5' : 'tier-lane-cards flex flex-wrap items-center gap-1.5'}
            >
              {/* Cards and lines are one flat run, so a line keeps its element, and
                  a keyboard its focus, as it passes a card. */}
              {[...linesAt(0), ...row.cards.flatMap((id, at) => {
                const card = byId.get(id);
                if (!card) return [];
                return [
                  <SortableTile
                    key={id}
                    card={card}
                    held={heldId === id}
                    wide={ranked}
                    onTap={() => onTile(id)}
                    onEject={() => onEject(id)}
                  />,
                  ...linesAt(at + 1),
                ];
              })]}

              {/* fg-subtle, not fg-disabled: this is a note to read, and only a
                  disabled control is exempt from 4.5:1. */}
              {row.cards.length === 0 && (
                <span className={`px-2 text-sm text-fg-subtle ${ranked ? 'py-6' : ''}`}>
                  {ranked ? 'Drag your first card here.' : 'Empty'}
                </span>
              )}
            </div>
          </SortableContext>

          {/* Ranking has no letters to press, so last place has a line. */}
          {ranked && heldId && (
            <button
              type="button"
              onClick={onZone}
              className="focus-pop mt-1.5 w-full rounded-pop-sm py-2 text-center text-sm font-bold
                text-pop-amber"
            >
              Place at the bottom
            </button>
          )}
        </div>
      </div>

      {editing && !ranked && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {/* Every row carries this same strip, so each control names its row
              — five rows of "Remove row" give a screen reader no way to tell
              which one it is on. The row goes in sr-only text after the
              visible words, so the spoken name still starts with them. */}
          <Button variant="neutral" size="sm" aria-label={`Move row ${row.label} up`} disabled={index === 0} onClick={() => onMove(-1)}>
            <Icon name="chevron" className="-rotate-90" />
          </Button>
          <Button variant="neutral" size="sm" aria-label={`Move row ${row.label} down`} disabled={index === count - 1} onClick={() => onMove(1)}>
            <Icon name="chevron" className="rotate-90" />
          </Button>
          <Button variant="neutral" size="sm" onClick={onFill}>
            Fill from tray<span className="sr-only"> into row {row.label}</span>
          </Button>
          <Button variant="neutral" size="sm" disabled={!row.cards.length} onClick={onClear}>
            Empty<span className="sr-only"> row {row.label}</span>
          </Button>
          <Button variant="danger" size="sm" disabled={!canRemove} onClick={onRemove}>
            Remove row<span className="sr-only"> {row.label}</span>
          </Button>
        </div>
      )}
    </div>
  );
}
