import { Banner } from '../../../shared/ui';

/** Why Start is shut, and what to do about it, for the problems a setting or a list fixes. */
export default function SetupProblem({ problem }) {
  if (problem !== 'short') return null;
  return (
    <Banner tone="warning" className="mb-4">
      These lists have too few cards. Play fewer times round, tick more under “What to act out”, or have someone add or update their list.
    </Banner>
  );
}
