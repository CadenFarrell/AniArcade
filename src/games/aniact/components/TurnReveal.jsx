import { TEAM_STYLE } from '../../../shared/components/teams/teamStyle';
import { Card, Mark } from '../../../shared/ui';
import CardFace from './CardFace';
import { POINT } from '../rules';

/**
 * The turn told back: the card, and what it was worth to the team. A void turn
 * (the actor left with the only copy of the card, or their team did) says so
 * instead. Right/wrong is a Mark, never colour alone.
 */
export default function TurnReveal({ game, players, youId = null, children }) {
  const nameOf = (id) => (id === youId ? 'You' : players.find((p) => p.id === id)?.name ?? 'Someone');
  const team = TEAM_STYLE[game.team].name;
  const actor = nameOf(game.actor);
  const { got, reveal } = game;
  const how = () => {
    if (game.void) return `${actor} or their team left, so nobody scores.`;
    if (got) return `${got.by ? nameOf(got.by) : 'Their team'} got it with ${got.left} second${got.left === 1 ? '' : 's'} left.`;
    if (game.gaveUp) return `${actor} skipped this one.`;
    return 'Nobody named it in time.';
  };

  return (
    <Card padding="lg">
      {reveal ? (
        <div className="mb-4 overflow-hidden rounded-pop border border-ink bg-surface">
          <CardFace key={reveal.key} card={reveal} />
        </div>
      ) : !game.void && <p className="mb-4 text-center text-fg-body">Turning the card over…</p>}
      <p className="mb-4 text-center text-fg-body">{how()}</p>
      {!game.void && (
        <p className="mb-5 flex items-center gap-2 border-y border-ink py-2">
          <span className="min-w-0 flex-1 font-bold text-fg-strong">{team} team</span>
          <Mark yes={Boolean(got)} label={got ? 'Got it' : 'Missed'} />
          <span className="w-10 text-right font-display font-bold text-pop-amber">+{got ? POINT : 0}</span>
        </p>
      )}
      {children}
    </Card>
  );
}
