import { PILES } from '../tiers';
import DuelArt from './DuelArt';
import { Button, Card, GhostButton } from '../../../shared/ui';

// One card, and which pile it goes in. The buttons stay mounted from card to
// card, so a keyboard or a thumb can run straight through a long list.
export default function DuelPiles({ card, left, onPile, onLeaveOut }) {
  return (
    <Card padding="lg" className="text-center">
      <h2 className="font-display text-xl font-bold text-fg-strong">How do you feel about this one?</h2>
      <p className="mb-4 text-base text-fg-helper">
        {left === 1 ? 'This is the last one to sort.' : `${left} left to sort.`}
      </p>
      {/* A fixed height, so the buttons under it never move between cards. */}
      <div className="mb-3 flex h-48 items-center justify-center">
        <DuelArt card={card} className="h-full max-w-full" />
      </div>
      <div aria-live="polite" className="mb-5 min-h-14">
        <p className="line-clamp-2 font-display text-lg font-extrabold leading-tight text-fg-strong">{card.title}</p>
        {card.subtitle && <p className="truncate text-sm text-fg-helper">{card.subtitle}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {PILES.map((label, row) => (
          <Button key={label} variant="secondary" size="md" fullWidth onClick={() => onPile(row)}>
            {label}
          </Button>
        ))}
      </div>
      <GhostButton className="mt-4" onClick={onLeaveOut}>Leave it out</GhostButton>
    </Card>
  );
}
