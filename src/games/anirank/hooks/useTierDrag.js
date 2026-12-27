import { useEffect, useRef, useState } from 'react';
import { MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import { moveCard, moveInRanking } from '../tiers';
import { TRAY, cardAt, entryIndex, rowAt, zoneId } from '../utils/tierDrop';

// Dragging on the tier board.
//
// WHAT YOU SEE IS WHERE IT LANDS. A card sliding inside its own row is
// dnd-kit's sortable: the others move out of its way. Sortable knows nothing of
// a card from another row or the unplaced strip, though, so those used to
// arrive with no gap to aim at. While a card is over somewhere it did not come
// from, `draft` is the list as if it had been dropped there, the board draws
// that, and the card is a member of the row like any other.
//
// The draft is only ever a picture. Letting go works out one row and one index
// and makes one call to tiers.js on the REAL list, and letting go nowhere
// throws the draft away.

// The top bar (h-14), then how close to an edge the page starts to scroll.
const TOP_BAR = 56;
const EDGE = 90;
const FASTEST = 16;
// A card lifted from the strip crosses the bottom edge on its way up. The page
// must not run off underneath it, so an edge scrolls only once it is held on.
const DWELL_MS = 250;
// Until it has cleared that edge once: a slow lift took longer than 250ms, and
// the board crept down far enough to drop the card a row off.
const LIFT_MS = 1000;

/** The boxes of a row's cards, where they LIE: offsetTop ignores the slide of a card moving aside. */
function cardBoxes(zone) {
  const base = zone.getBoundingClientRect();
  return [...zone.querySelectorAll('[data-card]')].map((node) => {
    const left = base.left + zone.clientLeft + node.offsetLeft;
    const top = base.top + zone.clientTop + node.offsetTop;
    return {
      id: node.dataset.card,
      rect: { left, top, right: left + node.offsetWidth, bottom: top + node.offsetHeight },
    };
  });
}

/**
 * What the pointer is over → { row, card, cards }, or null for nowhere.
 *
 * Read off the page as it is drawn NOW, not from dnd-kit's measured boxes. A
 * row that grows a line pushes the rows under it down, and those are not
 * measured again until the next drag.
 */
function targetAt(at, board) {
  if (!at || !board) return null;
  // Rows scrolled up behind the top bar cannot be seen, so they cannot be aimed at.
  const point = { x: at.x, y: Math.max(at.y, TOP_BAR) };
  const strip = document.querySelector('[data-strip]');
  const lanes = [...board.querySelectorAll('[data-lane]')]
    .map((node) => ({ id: node.dataset.lane, node, rect: node.getBoundingClientRect() }));
  const row = rowAt(point, strip?.getBoundingClientRect(), lanes);
  if (row == null || row === TRAY) return row && { row, card: null, cards: [] };
  const cards = cardBoxes(lanes.find((l) => l.id === row).node);
  return { row, card: cardAt(point, cards), cards };
}

/**
 * Returns the list to draw, the card in the air, a ref for the box holding the
 * rows, and what DndContext needs.
 */
export function useTierDrag({ list, ranked, onStart, onDrop }) {
  const [draggingId, setDraggingId] = useState(null);
  const [draft, setDraft] = useState(null);
  const board = useRef(null);

  // The card in the air, known at once rather than after the next render.
  const airborne = useRef(null);
  // The mouse is followed first-hand, because dnd-kit answers from its last
  // render. A flick let go before that render landed nowhere (an old note in
  // drag.spec.js had put it down to automation), and sometimes onDragEnd never
  // came at all, which left the board scrolling with a card in the air. So the
  // release itself ends a mouse drag, and whichever comes second does nothing.
  // A finger comes from the collision pass instead. Its events go to the element
  // it landed on, which is gone from the page once its card moves, and a hold is
  // never that quick.
  const pointer = useRef(null);
  const letGo = useRef(null);
  useEffect(() => {
    const follow = (e) => { pointer.current = { x: e.clientX, y: e.clientY }; };
    const release = () => letGo.current();
    const moves = ['mousedown', 'mousemove', 'mouseup'];
    for (const name of moves) window.addEventListener(name, follow, true);
    window.addEventListener('mouseup', release);
    return () => {
      for (const name of moves) window.removeEventListener(name, follow, true);
      window.removeEventListener('mouseup', release);
    };
  }, []);

  const sensors = useSensors(
    // A few pixels first, or every click on a card would be a drag.
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // A hold, so a swipe that starts on a card still scrolls the page.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } })
  );

  const collisionDetection = ({ droppableContainers, pointerCoordinates }) => {
    if (pointerCoordinates) pointer.current = pointerCoordinates;
    const to = targetAt(pointerCoordinates, board.current);
    const id = to && (to.card ?? zoneId(to.row));
    const droppableContainer = droppableContainers.find((c) => c.id === id);
    return droppableContainer ? [{ id, data: { droppableContainer } }] : [];
  };

  // The list with a card put down on a target.
  const put = (cardId, to) => {
    if (to.row === TRAY) return moveCard(list, cardId, null);
    // Already drawn in this row, so it takes the place of the card it is over,
    // which is where sortable shows the gap. Otherwise it is coming in.
    const index = to.cards.some((c) => c.id === cardId)
      ? to.cards.findIndex((c) => c.id === to.card)
      : entryIndex(pointer.current, to.cards, to.card, ranked);
    return ranked ? moveInRanking(list, cardId, index) : moveCard(list, cardId, to.row, index);
  };

  const stop = () => {
    airborne.current = null;
    setDraggingId(null);
    setDraft(null);
  };

  const finish = () => {
    const id = airborne.current;
    if (!id) return;
    const to = targetAt(pointer.current, board.current);
    stop();
    if (to) onDrop(put(id, to));
  };
  useEffect(() => { letGo.current = finish; });

  const handlers = {
    onDragStart: ({ active }) => {
      airborne.current = String(active.id);
      setDraggingId(airborne.current);
      onStart();
    },
    onDragOver: () => {
      const id = airborne.current;
      if (!id) return;
      const to = targetAt(pointer.current, board.current);
      if (!to) { setDraft(null); return; }
      // Already one of this row's cards, so sortable is moving the others aside.
      if (to.cards.some((c) => c.id === id)) return;
      setDraft(put(id, to));
    },
    onDragCancel: stop,
    onDragEnd: finish,
  };

  useEdgeScroll(Boolean(draggingId), pointer);

  return {
    shown: draft ?? list,
    board,
    draggingId,
    dndProps: { sensors, collisionDetection, autoScroll: false, ...handlers },
  };
}

/**
 * Scrolls the page while something is dragged near the top bar or just above
 * the strip. dnd-kit's own version works from the window's edges, and the strip
 * lies along the bottom one on a phone: lifting an unplaced card scrolled the board away.
 */
export function useEdgeScroll(active, pointer) {
  useEffect(() => {
    if (!active) return undefined;
    let frame;
    let since = 0;
    let lifting = null;
    const step = (now) => {
      frame = requestAnimationFrame(step);
      const y = pointer.current?.y;
      if (y == null) return;
      const strip = document.querySelector('[data-strip]');
      const box = strip?.getBoundingClientRect();
      // Beside the board it covers neither edge, and over it nothing scrolls.
      const side = strip?.dataset.strip === 'side';
      if (side && pointer.current.x >= box.left) { since = 0; return; }
      const floor = side || !box ? window.innerHeight : box.top;
      const up = TOP_BAR + EDGE - y;
      const down = y > floor ? 0 : y - (floor - EDGE);
      // Picked up in the strip, or already on the board?
      lifting ??= y > floor;
      if (y < floor - EDGE) lifting = false;
      const into = Math.max(up, down);
      if (into <= 0) { since = 0; return; }
      since ||= now;
      if (now - since < (lifting ? LIFT_MS : DWELL_MS)) return;
      const by = Math.ceil(Math.min(1, into / EDGE) * FASTEST);
      window.scrollBy(0, up > 0 ? -by : by);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [active, pointer]);
}
