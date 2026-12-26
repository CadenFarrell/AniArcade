import { Badge, Mark } from '../../../shared/ui';
import { verdictsOf } from '../rules';

/**
 * One player's names this round, and what the table said about each.
 *
 * PUBLIC, ON EVERY DEVICE, INCLUDING THE HOT SEAT'S. The trail is the entire
 * information channel of the game — the clauses are hidden but the evidence
 * about them is not — so this renders identically for the player inducing the
 * rules, the people answering, and anyone watching. Nothing here is gated on
 * who is looking.
 *
 * A BARE LIST RATHER THAN A CARD. It used to supply its own panel, which was
 * fine while exactly one trail was ever on screen; now the seat moves after
 * every name and TrailBoard stacks one of these per player, so a card each would
 * be cards inside a card. The wrapper owns the surface, this owns the rows.
 *
 * ONE NAME CARRIES ONE VERDICT: a single judge answers about the seat's own
 * clause, so the badge needs no owner. verdictsOf is the one place that
 * flattens the stored shapes (a verdict map, and a pre-attribution scalar from
 * an older build); if a row ever carries more than one, each is named.
 *
 * A MISS IS A ROW LIKE ANY OTHER, and that is the point of storing it in the
 * trail: "you already tried 'wears glasses'" is exactly the thing a player
 * forgets. It is marked rather than merely listed, because it cost three names
 * and the row has to say why the count jumped.
 *
 * A NO IS DRAWN AS LOUDLY AS A YES, and that is a deliberate reversal of the
 * arcade's usual palette rule. index.css assigns lime to yes/correct and red to
 * no/wrong, which is right everywhere else and actively misleading here: a `no`
 * is not a mistake, it is half the evidence, and a trail where the misses look
 * like failures reads as a scoreboard the player is losing rather than as the
 * notes they are meant to be reasoning from.
 */
export default function TrailList({ trail = [], nameFor, className = '' }) {
  if (!trail.length) {
    return (
      <p className={`py-2 text-base text-fg-subtle ${className}`}>
        Nothing named yet.
      </p>
    );
  }

  return (
    <ol className={`flex flex-col ${className}`}>
      {trail.map((entry, i) => {
        const verdicts = verdictsOf(entry);
        const missed = entry.kind === 'declaration';
        const hint = entry.kind === 'hint';
        return (
          // Index-keyed deliberately: the same name can legitimately be offered
          // twice (a player forgetting they tried it is itself information the
          // table answers again), so the text is not a unique key and a list
          // that de-duplicated would silently swallow the repeat.
          <li
            key={i}
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line
              py-2.5 last:border-0"
          >
            <span
              className={`w-5 flex-shrink-0 text-right font-display text-sm font-extrabold
                ${missed ? 'text-pop-red' : 'text-fg-subtle'}`}
            >
              {missed ? '✕' : i + 1}
            </span>
            <span className="min-w-0 flex-1 truncate text-lg text-fg-strong">
              {missed && <span className="text-fg-subtle">guessed </span>}
              {entry.text}
            </span>
            <span className="flex flex-shrink-0 flex-wrap justify-end gap-1.5">
              {hint ? <Badge tone="amber">Hint</Badge> : verdicts.length ? verdicts.map(({ judgeId, verdict }) => (
                // Named only when more than one person answered. A lone "YES"
                // needs no owner and a labelled one is noise on every row. A
                // stamped ✓/✗, never a coloured word.
                <Mark
                  key={judgeId ?? 'only'}
                  yes={verdict}
                  label={`${verdicts.length > 1 ? `${nameFor?.(judgeId) ?? '?'} ` : ''}${verdict ? 'yes' : 'no'}`}
                />
              )) : (
                // A name nobody was left to answer settles with no verdicts at
                // all — see rules.settlePending. Saying so beats a blank space
                // that reads as a badge failing to render.
                <Badge tone="neutral">—</Badge>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
