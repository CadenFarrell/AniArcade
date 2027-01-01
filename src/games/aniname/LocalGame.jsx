import { useState } from 'react';
import NameSetup from './components/NameSetup';
import LocalRound from './components/LocalRound';
import { dealGame, dealtKeys } from './deal';
import { readRecentDeals, rememberDealt } from '../../shared/utils/recentDeals';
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
  const [game, setGame] = useState(null); // { players, settings, deal, n }
  const { offer, clear, leave, onProgress, resume, quit } = useSavedRound('aniname', game, setGame);
  const [error, setError] = useState(null);

  const start = ({ players, settings }) => {
    const res = dealGame(players, settings, pack.pack, Math.random, { recent: readRecentDeals('aniname') });
    // A failed deal goes back to setup, where `error` is shown: from "Play
    // again" the round is on screen, and the error would land nowhere.
    if (res.error) { setError(res.error); setGame(null); return; }
    rememberDealt('aniname', dealtKeys(res.deal));
    setError(null);
    // `n` remounts the round on "play again", so its hook starts a fresh game.
    setGame((g) => ({ players, settings, deal: res.deal, n: (g?.n ?? 0) + 1 }));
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
            deal={game.deal}
            pack={pack.pack}
            onPlayAgain={() => start(game)}
            onBack={quit}
          />
        ) : (
          <NameSetup pack={pack} onStart={start} error={error} onBack={onBack} />
        )}
      </>
    </TablePortraits>
  );
}
