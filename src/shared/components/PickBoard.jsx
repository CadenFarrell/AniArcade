import { Button, Card, Icon } from '../ui';

/**
 * Everyone's picks for one player, side by side (shared/utils/pickBoard.js):
 * AniGuess's characters and AniTag's categories. You approve one, and approving
 * another moves your approval, so nobody's pick is ever taken down by
 * somebody else's.
 *
 * `render(value)` draws the pick and `labelOf(value)` names it, for the buttons:
 * several "Approve this pick" on one screen say nothing to a screen reader.
 *
 * With one voter there is nobody to agree with, so the button reads `soloLabel`
 * and the count is left out.
 */
export default function PickBoard({ picks, players, voterCount, myPlayerId, render, labelOf, onApprove, soloLabel = 'Use this pick' }) {
  if (!picks.length) return null;
  const nameOf = (id) => players.find((p) => p.id === id)?.name ?? 'Someone';

  return (
    <section aria-label="Picks" className="mb-6">
      <ul className="space-y-4">
        {picks.map((pick) => {
          const mine = pick.by === myPlayerId;
          const approved = pick.approvedBy.includes(myPlayerId);
          return (
            <li key={pick.by}>
              <Card padding="sm" className={approved ? 'border-pop-lime' : ''}>
                <div className="mb-3 flex items-center justify-between gap-3 text-sm text-fg-helper">
                  <span className="min-w-0 truncate">{mine ? 'Your pick' : `${nameOf(pick.by)}'s pick`}</span>
                  {voterCount > 1 && (
                    <span className="shrink-0 font-bold tabular-nums">
                      {pick.approvedBy.length} / {voterCount} approved
                    </span>
                  )}
                </div>
                {render(pick.value)}
                {pick.approvedBy.length > 0 && (
                  <p className="mt-3 text-sm text-fg-body">
                    <Icon name="check" className="mr-2 text-pop-lime" />
                    {pick.approvedBy.map(nameOf).join(', ')}
                  </p>
                )}
                <Button
                  variant={approved ? 'neutral' : 'success'}
                  size="lg"
                  fullWidth
                  className="mt-3"
                  onClick={() => onApprove(approved ? null : pick.id)}
                >
                  {approved ? 'You approved. Tap to undo.' : voterCount > 1 ? 'Approve this pick' : soloLabel}{' '}
                  <span className="sr-only">{labelOf(pick.value)}</span>
                </Button>
              </Card>
            </li>
          );
        })}
      </ul>
      {voterCount > 1 && (
        <p className="mt-3 text-center text-sm text-fg-subtle">Everyone has to approve the same pick.</p>
      )}
    </section>
  );
}
