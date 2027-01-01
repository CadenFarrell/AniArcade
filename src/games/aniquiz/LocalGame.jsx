import { useState } from 'react';
import QuizSetup from './components/QuizSetup';
import LocalRound from './components/LocalRound';
import { buildDeal } from './deal';
import { readRecent, rememberDeal } from './recent';
import { useFactPack } from '../../shared/hooks/useFactPack';
import { useSavedRound } from '../../shared/hooks/useSavedGame';
import ResumePrompt from '../../shared/components/ResumePrompt';
import { HubButton } from '../../shared/ui';
import TablePortraits from '../../shared/components/TablePortraits';
import { useMatchCall } from '../../shared/components/matchCall';

// Single-device play: setup, then the round, whose own last screen is the
// results. A thin router, like every other game's LocalGame.
//
// A refresh offers the unfinished game back (useSavedRound): a board is a long game.
// The deal and the answers so far are tens of KB; the players are saved as ids.
export default function LocalGame({ onExit, onBack }) {
  const callMatch = useMatchCall();
  const pack = useFactPack();
  const [game, setGame] = useState(null); // { players, settings, deal, n }
  const { offer, clear, leave, onProgress, resume, quit } = useSavedRound('aniquiz', game, setGame);
  const [error, setError] = useState(null);

  const start = ({ players, settings }) => {
    const res = buildDeal(pack.pack, players, settings, { recent: readRecent() });
    if (res.error) { setError(res.error); return; }
    rememberDeal(res.deal);
    setError(null);
    // `n` remounts the round on "play again", so its hook deals a fresh game
    // instead of keeping the finished one's state.
    setGame((g) => ({ players, settings, deal: res.deal, n: (g?.n ?? 0) + 1 }));
    // A timed list opens on a clue with its clock already running, so no call over that.
    if (res.deal.format !== 'quiz') callMatch();
  };

  // Faces shared out once for the whole table (see TablePortraits), so the turn
  // strip, the pass-the-device panel and the results all match the setup slots.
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
            deal={game.deal}
            settings={game.settings}
            pack={pack.pack}
            onPlayAgain={() => start(game)}
            onBack={quit}
          />
        ) : (
          <QuizSetup pack={pack} onStart={start} error={error} onBack={onBack} />
        )}
      </>
    </TablePortraits>
  );
}
