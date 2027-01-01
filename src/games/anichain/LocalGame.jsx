import { useState } from 'react';
import ChainSetup from './components/ChainSetup';
import LocalRound from './components/LocalRound';
import { useFactPack } from '../../shared/hooks/useFactPack';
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
  const pack = useFactPack();
  const [game, setGame] = useState(null); // { players, settings, teams, n }
  const { offer, clear, leave, onProgress, resume, quit } = useSavedRound('anichain', game, setGame);

  // `n` remounts the round on "play again", so its hook starts a fresh game.
  const start = ({ players, settings, teams }) => {
    setGame((g) => ({ players, settings, teams, n: (g?.n ?? 0) + 1 }));
    callMatch();
  };

  return (
    <TablePortraits players={game?.players}>
      <>
        <HubButton onClick={onExit} confirm={leave} />
        {offer && !game && (
          <ResumePrompt
            players={offer.players}
            waiting={pack.status === 'loading'}
            onResume={resume}
            onDiscard={clear}
          />
        )}
        {game ? (
          <LocalRound
            key={game.n}
            resumed={game.resumed}
            onProgress={onProgress}
            players={game.players}
            settings={game.settings}
            teams={game.teams}
            pack={pack.pack}
            onPlayAgain={() => start(game)}
            onBack={quit}
          />
        ) : (
          <ChainSetup pack={pack} onStart={start} onBack={onBack} />
        )}
      </>
    </TablePortraits>
  );
}
