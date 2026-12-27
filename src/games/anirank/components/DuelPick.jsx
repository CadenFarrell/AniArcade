import { MANY_LOVED } from '../duel';
import { PILES } from '../tiers';
import DuelArt from './DuelArt';
import { Button, Card } from '../../../shared/ui';

// Two cards, tap the better one. A double-check of the top few is the same
// screen with a line saying so, or being asked twice would look like a bug.
export default function DuelPick({ step, pair, loved, onPick, onNarrow }) {
  const check = step.step === 'check';
  const help = !check
    ? `${step.left === 1 ? 'Last pick' : `At most ${step.left} picks left`} for “${PILES[step.row]}”.`
    : step.again
      ? 'You’ve picked each of these once, so this one decides it.'
      : 'We’re asking about your top few once more, to be sure.';
  const narrow = !check && step.row === 0 && loved > MANY_LOVED;

  return (
    <Card padding="lg" className="text-center">
      <h2 className="font-display text-xl font-bold text-fg-strong">Which do you like more?</h2>
      <p className="mb-4 text-base text-fg-helper">{help}</p>
      <div className="grid grid-cols-2 gap-3">
        {pair.map((card, side) => (
          <button
            key={side}
            type="button"
            onClick={() => onPick(card.id)}
            className="focus-pop flex min-w-0 flex-col items-center gap-3 rounded-pop-sm border-2 border-line
              bg-surface-2 p-3 transition-colors hover:border-pop-amber"
          >
            <DuelArt card={card} className="h-48 w-full sm:h-72 sm:object-contain" />
            <span className="flex min-h-16 w-full flex-1 flex-col justify-center">
              <span className="line-clamp-3 break-words font-display text-base font-extrabold leading-tight text-fg-strong">
                {card.title}
              </span>
              {card.subtitle && <span className="truncate text-sm text-fg-helper">{card.subtitle}</span>}
            </span>
          </button>
        ))}
      </div>
      <Button variant="neutral" size="md" fullWidth className="mt-4" onClick={() => onPick(null)}>
        Too close to call
      </Button>
      {narrow && (
        <div className="mt-5 border-t border-line pt-4">
          <p className="mb-3 text-base text-fg-helper">
            You love {loved} of them, so this will take a while. You can narrow it down first.
          </p>
          <Button variant="secondary" size="sm" onClick={onNarrow}>Pick out your top ones</Button>
        </div>
      )}
    </Card>
  );
}
