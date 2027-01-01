import { useEffect, useState } from 'react';
import { useDeadline } from '../hooks/useDeadline';
import { TimerBar } from '../ui';
import { callLeft } from '../utils/matchOpening';

/**
 * One player's clock on a shared device. Mounted per player (the caller keys
 * it), so the deadline is fixed the moment the device is in their hands — the
 * pass-and-play rule AniTune's beginEntry states: everyone gets the same
 * seconds from when they are holding it, not from when the clue came up.
 *
 * Began as AniQuiz's; shared once AniFake's clue clock needed the same thing.
 * A clock that opens the match starts as its title card goes (utils/matchOpening.js).
 * `label` says what the time is for.
 */
export default function LocalClock({ ms, onExpire, label = 'Time to answer', className = 'mb-4' }) {
  const [deadline] = useState(() => Date.now() + callLeft() + ms);
  const clock = useDeadline(deadline, { windowMs: ms });
  useEffect(() => {
    if (clock.expired) onExpire();
    // onExpire is a fresh arrow each render; firing once on expiry is the point.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock.expired]);
  return <TimerBar className={className} secondsLeft={clock.secondsLeft} fraction={clock.fraction} label={label} />;
}
