import { useState } from 'react';
import { MANY_LOVED, picksLeft, resultBlocks } from '../duel';
import { PILES, isPileOrdered, rowOf } from '../tiers';
import DuelArt from './DuelArt';
import { Banner, Button, Card, GhostButton, Modal } from '../../../shared/ui';

const picks = (n) => `about ${n} ${n === 1 ? 'pick' : 'picks'}`;

// The ranking: place, name and score under a heading for each whole number. A
// pile that has not been put in order is shown as a pile, with no places or
// scores, because the player has not given any.
export default function DuelResult({
  list, byId, next, canCompare, onCarryOn, onOrderPile, onAskAgain, onMove, onLeaveOut, onBringBack,
  onChooseNames, onNarrow, onCompare,
}) {
  const [openId, setOpenId] = useState(null);
  const blocks = resultBlocks(list);
  const done = next.step === 'result';
  const loved = list.rows[0];
  const open = openId && byId.get(openId);
  const openRow = open ? list.rows.indexOf(rowOf(list, openId)) : -1;
  const close = (then) => { setOpenId(null); then?.(); };

  const line = (id, extra) => {
    const card = byId.get(id);
    return card && (
      <li key={id} className="border-b border-line last:border-0">
        <button
          type="button"
          onClick={() => setOpenId(id)}
          className="focus-pop flex w-full items-center gap-3 rounded-pop-sm py-2 text-left hover:bg-wash-soft"
        >
          {extra && (
            <span className="w-9 flex-shrink-0 text-center font-display text-lg font-black text-pop-amber">{extra.place}</span>
          )}
          <DuelArt card={card} className="h-12 w-10 flex-shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-display text-base font-extrabold text-fg-strong">{card.title}</span>
            {card.subtitle && <span className="block truncate text-sm text-fg-helper">{card.subtitle}</span>}
          </span>
          {extra && (
            <span className="flex-shrink-0 font-display text-lg font-extrabold text-fg-strong">{extra.score.toFixed(1)}</span>
          )}
        </button>
      </li>
    );
  };

  return (
    <>
      <h2 className="mb-1 text-center font-display text-xl font-bold text-fg-strong">
        {done ? 'Your ranking' : 'Your ranking so far'}
      </h2>
      <p className="mb-4 text-center text-base text-fg-helper">Tap one to move it or be asked again.</p>

      {!done && <Button size="lg" fullWidth className="mb-4" onClick={onCarryOn}>Carry on</Button>}
      {!isPileOrdered(loved) && loved.cards.length > MANY_LOVED && (
        <Banner className="mb-4">
          You love {loved.cards.length} of them. Fewer would be quicker to put in order.
          <Button variant="secondary" size="sm" className="mt-3 block" onClick={onNarrow}>Pick out your top ones</Button>
        </Banner>
      )}
      {!blocks.length && (
        <Card padding="lg" className="mb-4 text-center text-base text-fg-helper">Nothing is sorted yet.</Card>
      )}

      {blocks.map((block) => (block.heading ? (
        <Card key={`s${block.heading}-${block.entries[0].place}`} title={block.heading} className="mb-4">
          <ol>{block.entries.map((e) => line(e.id, e))}</ol>
        </Card>
      ) : (
        <Card key={`p${block.pile}`} title={`${PILES[block.pile]} (${block.ids.length})`} className="mb-4">
          <p className="mb-2 text-base text-fg-helper">These aren’t in order yet.</p>
          <ul>{block.ids.map((id) => line(id))}</ul>
          {/* Not while cards still need a pile: they come first, whatever is pressed. */}
          {next.step !== 'pile' && (
            <Button variant="secondary" size="md" fullWidth className="mt-4" onClick={() => onOrderPile(block.pile)}>
              Put these in order ({picks(picksLeft(list, block.pile))})
            </Button>
          )}
        </Card>
      )))}

      {list.skipped.some((id) => byId.has(id)) && (
        <Card title="Left out" className="mb-4">
          <div className="flex flex-wrap gap-2">
            {list.skipped.filter((id) => byId.has(id)).map((id) => (
              <Button key={id} variant="neutral" size="sm" onClick={() => onBringBack(id)}>
                Bring back {byId.get(id).title}
              </Button>
            ))}
          </div>
        </Card>
      )}

      <div className="flex flex-col gap-3">
        {onChooseNames && <Button variant="neutral" size="md" fullWidth onClick={onChooseNames}>Change who’s in it</Button>}
        {canCompare && <Button variant="secondary" size="md" fullWidth onClick={onCompare}>Compare</Button>}
      </div>

      {open && openRow >= 0 && (
        <Modal onClose={() => close()} width="sm" labelledBy="duel-card-title">
          <h2 id="duel-card-title" className="mb-4 font-display text-xl font-black text-fg-strong">{open.title}</h2>
          <div className="flex flex-col gap-2">
            {list.rows[openRow].cards.length > 1 && (
              <Button variant="primary" fullWidth onClick={() => close(() => onAskAgain(openId))}>Ask me again</Button>
            )}
            {PILES.map((label, row) => row !== openRow && (
              <Button key={label} variant="secondary" fullWidth onClick={() => close(() => onMove(openId, row))}>
                Move to “{label}”
              </Button>
            ))}
            <Button variant="neutral" fullWidth onClick={() => close(() => onLeaveOut(openId))}>Leave it out</Button>
            <GhostButton onClick={() => close()}>Cancel</GhostButton>
          </div>
        </Modal>
      )}
    </>
  );
}
