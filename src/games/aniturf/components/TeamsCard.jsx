import SharedTeamsCard from '../../../shared/components/teams/TeamsCard';
import { Icon } from '../../../shared/ui';

// AniTurf's teams card: the shared one (shared/components/teams/TeamsCard.jsx)
// with the crown, each team's clue-giver.
// Shared by local setup (`canEdit` on every row) and the online lobby (each
// player moves only themselves; only the host hands out crowns).
export default function TeamsCard({ teams, givers, players, canMove = () => true, canCrown = true, onMove, onCrown, youId = null }) {
  return (
    <SharedTeamsCard
      teams={teams}
      players={players}
      canMove={canMove}
      onMove={onMove}
      youId={youId}
      givers={givers}
      canCrown={canCrown}
      onCrown={onCrown}
      note={<><Icon name="crown" /> gives the clues and sees whose characters are whose. Each team needs two players.</>}
    />
  );
}
