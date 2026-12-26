import { monthLabel, shiftMonth } from '../shared/utils/months';
import { Button, Icon } from '../shared/ui';

/** A board's month, one back or forward, between `earliest` and `latest` (each a month's first moment). */
export default function MonthStepper({ month, earliest, latest, onChange }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Button
        variant="secondary"
        size="sm"
        aria-label="Previous month"
        onClick={() => onChange(shiftMonth(month, -1))}
        disabled={month <= earliest}
      >
        <Icon name="chevron" className="rotate-180" />
      </Button>
      <h3 aria-live="polite" className="font-display text-xl font-bold text-fg-strong">
        {monthLabel(month)}
      </h3>
      <Button
        variant="secondary"
        size="sm"
        aria-label="Next month"
        onClick={() => onChange(shiftMonth(month, 1))}
        disabled={month >= latest}
      >
        <Icon name="chevron" />
      </Button>
    </div>
  );
}
