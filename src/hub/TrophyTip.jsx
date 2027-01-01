import Kachi from '../shared/components/Kachi';
import { Button, Icon } from '../shared/ui';

// Kachi pointing up at the trophy, once (recordTip.js decides when). On demand
// (onDemand.js), because the hub's first paint must not carry her stylesheet. In the page
// rather than floating, so it covers no tile and never meets the "Lists updated" notice
// pinned to the bottom. Not called RecordTip: Windows would open recordTip.js for it.
export default function TrophyTip({ onOpen, onDismiss }) {
  return (
    <div role="status" className="mx-auto mb-5 max-w-2xl text-left">
      <Kachi look="up-happy" flip>
        <p>Your wins and achievements are saved here.</p>
        <div className="mt-2 flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onOpen}>See my record</Button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss"
            className="focus-pop grid h-11 w-11 flex-shrink-0 place-items-center rounded-pop-sm text-fg-body hover:text-fg-strong"
          >
            <Icon name="cross" className="text-sm" />
          </button>
        </div>
      </Kachi>
    </div>
  );
}
