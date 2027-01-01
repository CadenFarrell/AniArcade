import { useState } from 'react';
import DodgeSetup from './components/DodgeSetup';
import LocalRound from './components/LocalRound';
import { openGame } from './deal';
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
  const [game, setGame] = useState(null); // { players, settings, judge, opening, n }
  const { offer, clear, leave, onProgress, resume, quit } = useSavedRound('anidodge', game, setGame);

  const start = ({ players, settings, judge }) => {
    // `n` remounts the round on "play again", so its hook starts a fresh game.
    // Play again keeps the judge picked in setup (a Random pick re-rolls).
    setGame((g) => ({ players, settings, judge, opening: openGame(players, settings, judge), n: (g?.n ?? 0) + 1 }));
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
            opening={game.opening}
            pack={pack.pack}
            settings={game.settings}
            onPlayAgain={() => start(game)}
            onBack={quit}
          />
        ) : (
          <DodgeSetup pack={pack} onStart={start} onBack={onBack} />
        )}
      </>
    </TablePortraits>
  );
}
