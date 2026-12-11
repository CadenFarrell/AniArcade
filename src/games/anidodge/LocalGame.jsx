import { useState } from 'react';
import DodgeSetup from './components/DodgeSetup';
import LocalRound from './components/LocalRound';
import { openGame } from './deal';
import { useFactPack } from '../../shared/hooks/useFactPack';
import { HubButton } from '../../shared/ui';
import TablePortraits from '../../shared/components/TablePortraits';

// Single-device play: setup, then the round, whose own last screen is the
// results. A thin router, like every other game's LocalGame. Not resumable —
// the Hub button says so.
export default function LocalGame({ onExit, onBack }) {
  const pack = useFactPack();
  const [game, setGame] = useState(null); // { players, settings, judge, opening, n }

  const start = ({ players, settings, judge }) => {
    // `n` remounts the round on "play again", so its hook starts a fresh game.
    // Play again keeps the judge picked in setup (a Random pick re-rolls).
    setGame((g) => ({ players, settings, judge, opening: openGame(players, settings, judge), n: (g?.n ?? 0) + 1 }));
  };

  return (
    <TablePortraits players={game?.players}>
      <>
        <HubButton onClick={onExit} confirm={game ? 'This game will be lost.' : null} />
        {game ? (
          <LocalRound
            key={game.n}
            players={game.players}
            opening={game.opening}
            pack={pack.pack}
            settings={game.settings}
            onPlayAgain={() => start(game)}
            onBack={() => setGame(null)}
          />
        ) : (
          <DodgeSetup pack={pack} onStart={start} onBack={onBack} />
        )}
      </>
    </TablePortraits>
  );
}
