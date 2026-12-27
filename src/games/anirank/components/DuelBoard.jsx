import { useState } from 'react';
import {
  answerCheck, answerPick, askAgain, bringBack, chooseCards, leaveOut, moveToPile, nextStep, orderPile, trimLove,
} from '../duel';
import DuelChoose from './DuelChoose';
import DuelPick from './DuelPick';
import DuelPiles from './DuelPiles';
import DuelResult from './DuelResult';
import { Banner, Button, GhostButton, Screen } from '../../../shared/ui';

// "This or that", the guided ranking: whichever question duel.js says comes
// next, and the result when there is none. Every answer is saved as it is
// given, so there is nothing to lose by leaving.
//
// Two things live here and not in the list, because they belong to this visit:
// the answers Undo can take back, and whether the player is looking at the
// result early.
export default function DuelBoard({
  list, cards, dropped = 0, saveError, canCompare, onChange, onCompare, onBack,
}) {
  const [past, setPast] = useState([]);
  const [peeking, setPeeking] = useState(false);
  const [choosing, setChoosing] = useState(null); // null | 'names' | 'love'

  const byId = new Map(cards.map((c) => [c.id, c]));
  const next = nextStep(list, cards);

  // A stale tap comes back as the same list, and is neither saved nor undoable.
  const apply = (changed) => {
    if (changed === list) return;
    setPast((prev) => [...prev, list]);
    onChange(changed);
  };
  const undo = () => {
    setPast((prev) => prev.slice(0, -1));
    onChange(past[past.length - 1]);
  };

  const step = choosing || next.step === 'choose' ? 'choose' : peeking ? 'result' : next.step;
  const loved = list.rows[0].cards;
  const asking = step === 'pile' || step === 'pick' || step === 'check';

  const body = () => {
    if (step === 'choose') {
      const love = choosing === 'love';
      return (
        <DuelChoose
          key={love ? 'love' : 'names'}
          title={love ? 'Pick out your top ones' : 'Who do you want to rank?'}
          hint={love
            ? 'Tap your very favourites. The others move to Like it.'
            : 'Tap every character you care about. You’ll only be asked about these.'}
          cards={love ? loved.map((id) => byId.get(id)).filter(Boolean) : cards}
          // Narrowing starts from nobody: picking a few out of many is fewer taps.
          initial={love ? [] : list.chosen ?? []}
          min={love ? 1 : 2}
          onDone={(ids) => {
            apply(love ? trimLove(list, ids) : chooseCards(list, ids));
            setChoosing(null);
            setPeeking(false);
          }}
          onCancel={choosing ? () => setChoosing(null) : null}
        />
      );
    }
    if (step === 'pile') {
      return (
        <DuelPiles
          card={byId.get(next.card)}
          left={next.left}
          onPile={(row) => apply(moveToPile(list, next.card, row))}
          onLeaveOut={() => apply(leaveOut(list, next.card))}
        />
      );
    }
    if (step === 'pick' || step === 'check') {
      const answer = step === 'pick' ? answerPick : answerCheck;
      return (
        <DuelPick
          step={next}
          pair={next.pair.map((id) => byId.get(id))}
          loved={loved.length}
          onPick={(id) => apply(answer(list, id))}
          onNarrow={() => setChoosing('love')}
        />
      );
    }
    return (
      <DuelResult
        list={list}
        byId={byId}
        next={next}
        canCompare={canCompare}
        onCarryOn={() => setPeeking(false)}
        onOrderPile={(row) => { apply(orderPile(list, row)); setPeeking(false); }}
        onAskAgain={(id) => { apply(askAgain(list, id)); setPeeking(false); }}
        onMove={(id, row) => { apply(moveToPile(list, id, row)); setPeeking(true); }}
        onLeaveOut={(id) => { apply(leaveOut(list, id)); setPeeking(true); }}
        onBringBack={(id) => { apply(bringBack(list, id)); setPeeking(false); }}
        onChooseNames={list.items === 'characters' ? () => setChoosing('names') : null}
        onNarrow={() => setChoosing('love')}
        onCompare={onCompare}
      />
    );
  };

  return (
    // Keyed by the kind of screen, so a new kind opens at the top of the page
    // while one question after another leaves the page where it is.
    <Screen key={asking ? 'asking' : step} width="md" onBack={onBack} backLabel="← Saved lists">
      <h1 className="mb-4 text-center font-display text-2xl font-black text-fg-strong">
        {list.name || 'Untitled list'}
      </h1>

      {saveError && <Banner tone="danger" className="mb-4">{saveError}</Banner>}
      {dropped > 0 && (
        <Banner tone="warning" className="mb-4">
          {dropped === 1 ? 'One entry is' : `${dropped} entries are`} no longer on your list, so{' '}
          {dropped === 1 ? 'it has' : 'they have'} been taken out of this ranking.
        </Banner>
      )}

      {body()}

      {step !== 'choose' && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button variant="neutral" size="sm" disabled={!past.length} onClick={undo}>Undo</Button>
          {asking && <GhostButton onClick={() => setPeeking(true)}>See my list so far</GhostButton>}
        </div>
      )}
    </Screen>
  );
}
