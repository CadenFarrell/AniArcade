import { useState } from 'react';
import OutSetup from './components/OutSetup';
import LocalRound from './components/LocalRound';
import { dealGame, dealtKeys } from './deal';
import { dealtBoardIds, seatBoards } from './boards';
import { loadBoards } from './hooks/useCustomBoards';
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
  const { offer, clear, leave, onProgress, resume, quit } = useSavedRound('aniout', game, setGame);
  const [error, setError] = useState(null);

  const start = ({ players, settings }) => {
    // Custom boards are read from storage here, not passed down from setup, so
    // "Play again" deals what is saved now (boards.js; the maker sits out).
    const res = dealGame(players, settings, pack.pack, Math.random, {
      recent: readRecentDeals('aniout'),
      boards: settings.customBoards === 'off' ? [] : seatBoards(loadBoards(), players),
      recentBoards: readRecentDeals('aniout-boards'),
    });
    // A failed deal goes back to setup, where `error` is shown. From "Play
    // again" the round is on screen, and leaving it there made the button do
    // nothing at all (the error landed on a setup screen nobody could see).
    if (res.error) { setError(res.error); setGame(null); return; }
    rememberDealt('aniout', dealtKeys(res.deal));
    const boardIds = dealtBoardIds(res.deal);
    if (boardIds.length) rememberDealt('aniout-boards', boardIds);
    setError(null);
    // `n` remounts the round on "play again", so its hook starts a fresh game.
    setGame((g) => ({ players, settings, deal: res.deal, n: (g?.n ?? 0) + 1 }));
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
            deal={game.deal}
            onPlayAgain={() => start(game)}
            onBack={quit}
          />
        ) : (
          <OutSetup pack={pack} onStart={start} error={error} onBack={onBack} />
        )}
      </>
    </TablePortraits>
  );
}
