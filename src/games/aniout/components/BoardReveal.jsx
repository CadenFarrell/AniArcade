import { Card, GhostButton, Mark } from '../../../shared/ui';
import { Face } from './CardGrid';

const LETTERS = ['A', 'B', 'C', 'D'];

// A "Groups of four" board revealed — RevealPanel's twin. Each true group as a
// row: what joins them in a sentence, then its four with their show and their
// value for it. Then what each player made of the board. Right/wrong is a Mark
// (✓/✗ with its word), never colour alone.
//
// A TYPED board lists, under each player, every group they got right with what
// they typed for it, and — where the app said no — "Accept" / "Undo" for
// whoever `canAccept(ownerId)` allows (RevealPanel's rule, per group).
export default function BoardReveal({
  set, game, deal, players, youId = null, canAccept = () => false, onAccept, children,
}) {
  const byKey = new Map(set.cards.map((c) => [c.key, c]));
  const who = (p) => (youId && p.id === youId ? 'You' : p.name);
  const rows = players.filter((p) => game.picks?.[p.id]);
  const n = set.groups.length;
  const typed = deal.reasonsOn && set.style === 'type';
  const author = set.authorId ? players.find((p) => p.id === set.authorId) : null;
  // The true group a player's group i matched, for naming it on their line.
  const trueGroupOf = (keys) => set.groups.find((tg) => tg.keys.length === keys.length && keys.every((k) => tg.keys.includes(k)));

  return (
    <>
      <section className="mb-5 grid gap-3" aria-label="The groups">
        {set.groups.map((g) => (
          <div key={g.keys.join('|')} className="border-2 border-ink bg-surface p-2 sm:p-3">
            <p className="mb-2 font-display text-base font-bold uppercase leading-tight tracking-wide text-fg-strong [overflow-wrap:anywhere]">
              {g.sentence}
            </p>
            <ul className="grid grid-cols-4 gap-1.5">
              {g.keys.map((k) => {
                const c = byKey.get(k) ?? { key: k, name: '?' };
                return (
                  <li key={k} className="flex flex-col border-2 border-ink bg-surface">
                    <Face card={c} />
                    <div className="flex flex-1 flex-col px-1 py-1">
                      <span className="text-xs font-bold leading-tight text-fg-strong [overflow-wrap:anywhere]">{c.name}</span>
                      {c.series && <span className="text-[11px] leading-snug text-fg-helper [overflow-wrap:anywhere]">{c.series}</span>}
                      {c.note && (
                        <span className="mt-0.5 font-display text-[11px] font-bold uppercase leading-tight text-fg-body [overflow-wrap:anywhere]">
                          {c.note}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>
      <Card padding="lg">
        {set.custom && (
          <p className="mb-4 text-center text-sm text-fg-helper">
            {author ? `${who(author)} made this one.` : 'A board one of you made.'}
          </p>
        )}
        {rows.length > 0 && (
          <ul className="mb-5 divide-y-2 divide-ink border-y-2 border-ink" aria-label="Sorts">
            {rows.map((p) => {
              const pick = game.picks[p.id];
              const right = pick.groupsRight ?? 0;
              return (
                <li key={p.id} className="py-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-bold text-fg-strong">{who(p)}</span>
                    <span className="min-w-0 flex-1 text-fg-body [overflow-wrap:anywhere]">
                      {right} of {n} group{n === 1 ? '' : 's'}
                    </span>
                    <Mark yes={pick.correct} label={pick.correct ? 'Sorted' : 'Not quite'} />
                    {deal.reasonsOn && right > 0 && (
                      <Mark yes={pick.reasonRight} label={`${pick.reasonsRight ?? 0} why`} />
                    )}
                    <span className="w-10 text-right font-display font-bold text-pop-amber">+{pick.delta ?? 0}</span>
                  </div>
                  {typed && (
                    <ul className="mt-1 grid gap-1" aria-label={`${p.name}’s reasons`}>
                      {(pick.groups ?? []).map((g, i) => {
                        if (!pick.rightGroups?.[i]) return null;
                        const truth = trueGroupOf(g);
                        const ok = Boolean(pick.matched?.[i] || pick.accepted?.[i]);
                        return (
                          <li key={g.join('|')} className="flex flex-wrap items-center gap-x-2 text-sm">
                            <span className="min-w-0 flex-1 text-fg-body [overflow-wrap:anywhere]">
                              {truth?.sentence ?? `Group ${LETTERS[i]}`}: “{pick.reasonTexts?.[i] ?? ''}”
                            </span>
                            <Mark yes={ok} label={pick.accepted?.[i] ? 'Accepted' : (ok ? 'Why' : 'Not why')} />
                            {!pick.matched?.[i] && canAccept(p.id) && onAccept && (
                              <GhostButton
                                className="text-xs"
                                aria-label={`${pick.accepted?.[i] ? 'Undo accepting' : 'Accept'} ${p.name}’s reason for group ${LETTERS[i]}`}
                                onClick={() => onAccept(p.id, i)}
                              >
                                {pick.accepted?.[i] ? 'Undo' : 'Accept'}
                              </GhostButton>
                            )}
                          </li>
                        );
                      })}
                    </ul>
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
