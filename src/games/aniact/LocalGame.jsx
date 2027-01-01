import { useState } from 'react';
import ActSetup from './components/ActSetup';
import LocalRound from './components/LocalRound';
import { useSavedRound } from '../../shared/hooks/useSavedGame';
import ResumePrompt from '../../shared/components/ResumePrompt';
import { HubButton } from '../../shared/ui';
import TablePortraits from '../../shared/components/TablePortraits';
import { useMatchCall } from '../../shared/components/matchCall';

// Single-device play: setup, then the round, whose own last screen is the
// results. A thin router, like every other game's LocalGame. A refresh
// offers the unfinished game back (useSavedRound).
export default function LocalGame({ onExit, onBack }) {
  const callMatch = useMatchCall();
  const [game, setGame] = useState(null); // { players, teams, settings, n }
  const { offer, clear, leave, onProgress, resume, quit } = useSavedRound('aniact', game, setGame);

  // `n` remounts the round on "play again", so its hook starts a fresh game.
  const start = ({ players, teams, settings }) => {
    setGame((g) => ({ players, teams, settings, n: (g?.n ?? 0) + 1 }));
    callMatch();
  };

  return (
    <TablePortraits players={game?.players}>
      <>
        <HubButton onClick={onExit} confirm={leave} />
        {offer && !game && <ResumePrompt players={offer.players} onResume={resume} onDiscard={clear} />}
        {game ? (
          <LocalRound
            key={game.n}
            resumed={game.resumed}
            onProgress={onProgress}
            players={game.players}
            teams={game.teams}
            settings={game.settings}
            onPlayAgain={() => start(game)}
            onBack={quit}
          />
        ) : (
          <ActSetup onStart={start} onBack={onBack} />
        )}
      </>
    </TablePortraits>
  );
}
