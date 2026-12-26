import { Banner } from '../../../shared/ui';

// "These lists hold fewer categories than rounds", and what to do about it —
// one component, so setup and the lobby give the same advice.
export default function ShortBanner({ rounds, found, shared = false, online = false }) {
  return (
    <Banner tone="warning" className="mb-4">
      These lists only have enough for {found} categories, and this game needs {rounds}. Play fewer rounds,
      {shared ? ' turn off “Shared shows only” (More settings),' : ''}
      {online ? ' or have someone add a bigger list.' : ' or tap a player’s face to add or update their list.'}
    </Banner>
  );
}
