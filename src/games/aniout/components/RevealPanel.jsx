import { Card, GhostButton, Mark } from '../../../shared/ui';
import CardGrid from './CardGrid';

// The reveal: the grid again with the odd one stamped and every card's show and
// value printed, the connection in a sentence, then what each player picked.
// Right/wrong is a Mark (a ✓/✗ shape with its word), never colour alone.
// `youId` names this device's player "You" online.
//
// A TYPED reason is printed under its pick, and where the app said no beside a
// right pick, the table can overrule it: "Accept" (and "Undo"), offered to
// whoever `canAccept(ownerId)` allows — locally everybody, online everybody but
// the reason's writer (rules.acceptReason). A custom board names its maker.
export default function RevealPanel({
  set, game, deal, players, youId = null, canAccept = () => false, onAccept, children,
}) {
  const odd = set.cards.find((c) => c.key === set.odd);
  const nameOfCard = (key) => set.cards.find((c) => c.key === key)?.name ?? 'nobody';
  const who = (p) => (youId && p.id === youId ? 'You' : p.name);
  const rows = players.filter((p) => game.picks?.[p.id]);
  const author = set.authorId ? players.find((p) => p.id === set.authorId) : null;
  const typed = deal.reasonsOn && set.style === 'type';

  return (
    <>
      <CardGrid cards={set.cards} oddKey={set.odd} />
      <Card padding="lg">
        <p className="text-center font-display text-2xl font-bold uppercase leading-tight tracking-wide text-fg-strong [overflow-wrap:anywhere]">
          {set.sentence}
        </p>
        <p className="mb-4 text-center text-fg-body">…except {odd?.name ?? 'one'}.</p>
        {set.custom && (
          <p className="mb-4 text-center text-sm text-fg-helper">
            {author ? `${who(author)} made this one.` : 'A board one of you made.'}
          </p>
        )}
        {rows.length > 0 && (
          <ul className="mb-5 divide-y-2 divide-ink border-y-2 border-ink" aria-label="Picks">
            {rows.map((p) => {
              const pick = game.picks[p.id];
              const overrulable = typed && pick.correct && !pick.matched;
              return (
                <li key={p.id} className="py-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-bold text-fg-strong">{who(p)}</span>
                    <span className="min-w-0 flex-1 text-fg-body [overflow-wrap:anywhere]">picked {nameOfCard(pick.card)}</span>
                    <Mark yes={pick.correct} label={pick.correct ? 'Right' : 'Wrong'} />
                    {deal.reasonsOn && pick.correct && (
                      <Mark yes={pick.reasonRight} label={reasonLabel(pick)} />
                    )}
                    <span className="w-10 text-right font-display font-bold text-pop-amber">+{pick.delta ?? 0}</span>
                  </div>
                  {typed && pick.reasonText && (
                    <div className="mt-1 flex flex-wrap items-center gap-x-2">
                      <span className="min-w-0 flex-1 text-sm text-fg-body [overflow-wrap:anywhere]">“{pick.reasonText}”</span>
                      {overrulable && canAccept(p.id) && onAccept && (
                        <GhostButton
                          className="text-xs"
                          aria-label={`${pick.accepted ? 'Undo accepting' : 'Accept'} ${p.name}’s reason`}
                          onClick={() => onAccept(p.id)}
                        >
                          {pick.accepted ? 'Undo' : 'Accept'}
                        </GhostButton>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {children}
      </Card>
    </>
  );
}

function reasonLabel(pick) {
  if (pick.accepted) return 'Accepted';
  return pick.reasonRight ? 'Reason' : 'Not why';
}
