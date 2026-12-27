import { useState } from 'react';
import ActSetup from './components/ActSetup';
import LocalRound from './components/LocalRound';
import { HubButton } from '../../shared/ui';
import TablePortraits from '../../shared/components/TablePortraits';

// Single-device play: setup, then the round, whose own last screen is the
// results. A thin router, like every other game's LocalGame. Not resumable —
// the Hub button says so.
export default function LocalGame({ onExit, onBack }) {
  const [game, setGame] = useState(null); // { players, teams, settings, n }

  // `n` remounts the round on "play again", so its hook starts a fresh game.
  const start = ({ players, teams, settings }) => setGame((g) => ({ players, teams, settings, n: (g?.n ?? 0) + 1 }));

  return (
    <TablePortraits players={game?.players}>
      <>
        <HubButton onClick={onExit} confirm={game ? 'This game will be lost.' : null} />
        {game ? (
          <LocalRound
            key={game.n}
            players={game.players}
            teams={game.teams}
            settings={game.settings}
            onPlayAgain={() => start(game)}
            onBack={() => setGame(null)}
          />
        ) : (
          <ActSetup onStart={start} onBack={onBack} />
        )}
      </>
    </TablePortraits>
  );
}
