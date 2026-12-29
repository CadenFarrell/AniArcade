import { useState } from 'react';
import { MAX_BID, MIN_BID, OPENING_BID, pointsFor } from '../rules';
import { StartBar } from '../../../shared/components/SetupLayout';
import { Button } from '../../../shared/ui';
import NumberInput from '../../../shared/ui/NumberInput';

// Where a value sits before the bidder touches it: one under the bid to beat,
// or the middle of the range for an opener. Never a number they cannot bid.
const startingBid = (bid) => (bid ? Math.max(MIN_BID, bid.n - 1) : OPENING_BID);

// One player's turn to bid: lower than the bid on the table, or pass. The
// opener cannot pass — somebody has to set the first price — so their Pass is
// disabled, and the round's heading says why. What the number is WORTH is
// printed beside the buttons, because "six tiles" is the choice and "ten
// points" is why it matters.
//
// The whole control is the pinned bar, stepper included: a card under the board
// slid behind the bar on a phone, and what it saves is height for the open
// tiles the bid is judged on.
//
// Keyed by the caller per turn, so the stepper never carries a value over from
// the last bidder.
export default function BidPanel({ bid, onBid, onPass, missCost = 0 }) {
  const ceiling = bid ? bid.n - 1 : MAX_BID;
  const [n, setN] = useState(() => Math.min(ceiling, startingBid(bid)));
  const valid = Number.isInteger(n) && n >= MIN_BID && n <= ceiling;

  return (
    <StartBar
      width="md"
      ready
      field={(
        <NumberInput
          id="anipeek-bid"
          ariaLabel="Tiles"
          min={MIN_BID}
          max={ceiling}
          value={n}
          onChange={setN}
          className="mx-auto"
        />
      )}
      status={valid
        ? (
          <>
            Worth <span className="font-bold text-pop-amber">{pointsFor(n)} points</span> if you name them
            {missCost ? `, −${missCost} if you miss` : ''}.
          </>
        )
        : `Bid ${MIN_BID}–${ceiling}.`}
    >
      <Button variant="neutral" size="lg" disabled={!bid} onClick={onPass}>
        Pass
      </Button>
      <Button variant="primary" size="lg" disabled={!valid} onClick={() => onBid(n)}>
        {valid ? `Bid ${n}` : 'Bid'}
      </Button>
    </StartBar>
  );
}
