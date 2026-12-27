import { Button } from '../../../shared/ui';
import CardFace from './CardFace';

/** The picked card, once more, and the press that starts the clock. */
export default function ReadyPanel({ card, note, onStart }) {
  return (
    <div className="mx-auto max-w-sm">
      <div className="mb-4 overflow-hidden rounded-pop border border-ink bg-surface">
        <CardFace key={card.key} card={card} />
      </div>
      <p className="mb-4 text-center text-sm text-fg-body">{note}</p>
      <Button variant="primary" size="lg" fullWidth onClick={onStart}>Start acting</Button>
    </div>
  );
}
