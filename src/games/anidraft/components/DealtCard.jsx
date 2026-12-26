import { Card } from '../../../shared/ui';
import CardFace from './CardFace';

// "Random": the one character this pick is, in the board's place. There is
// nothing to choose but where they go, and nobody sees who is next.
export default function DealtCard({ card, title }) {
  if (!card) return null;
  return (
    <Card title={title} padding="sm" className="mb-5">
      <div className="flex items-center gap-4 p-1">
        <div className="w-28 shrink-0">
          <CardFace card={card} className="rounded-pop border border-ink" />
        </div>
        <div className="min-w-0">
          <p className="font-display text-2xl font-bold leading-tight text-fg-strong [overflow-wrap:anywhere]">{card.name}</p>
          {card.series && <p className="mt-1 text-sm text-fg-helper [overflow-wrap:anywhere]">{card.series}</p>}
        </div>
      </div>
    </Card>
  );
}
