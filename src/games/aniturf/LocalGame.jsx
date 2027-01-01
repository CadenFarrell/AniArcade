import { useCallback, useState } from 'react';
import AniTurfSetup from './components/AniTurfSetup';
import LocalRound from './components/LocalRound';
import AniTurfResults from './components/AniTurfResults';
import { drawBoard } from './utils/board';
import { readRecentDeals, rememberDealt } from '../../shared/utils/recentDeals';
import { CELLS, applyWin, pickStartTeam, rotateGivers } from './rules';
import { useSavedGame } from '../../shared/hooks/useSavedGame';
import ResumePrompt from '../../shared/components/ResumePrompt';
import { HubButton } from '../../shared/ui';
import TablePortraits from '../../shared/components/TablePortraits';
import { useMatchCall } from '../../shared/components/matchCall';

// Single-device pass-and-play: a thin view-router holding a `view` string,
// the same shape as every game's LocalGame.
export default function LocalGame({ onExit, onBack }) {
  const callMatch = useMatchCall();
  const [view, setView] = useState('setup'); // setup | round | results
  const [error, setError] = useState(null);
  // What setup chose — players, teams, crowns, settings — kept whole so Play
  // again can deal the next game and "Change teams" can reopen setup as it was.
  const [table, setTable] = useState(null);
  const [setup, setSetup] = useState(null); // the round's own inputs, board included
  const [finished, setFinished] = useState(null);
  const [totals, setTotals] = useState({});
  // Bumped per game so LocalRound remounts and deals a fresh key rather than
  // reusing a hook whose lazy initializer has already run.
  const [roundKey, setRoundKey] = useState(0);
  // A round read back from the save, for LocalRound to open on.
  const [resumed, setResumed] = useState(null);

  // The running totals go with the game. Every AniTurf game is a finished one in the play
  // history, so its own result clears the save (handleFinish).
  const { offer, take, save, clear, leave } = useSavedGame('aniturf');
  const handleProgress = useCallback((round) => {
    const { players, ...rest } = table;
    save(players, { table: rest, setup, totals, round });
  }, [table, setup, totals, save]);

  const resume = () => {
    const { players, data } = take() ?? {};
    if (!data?.table || !data.setup || !data.round) { clear(); return; }
    setTable({ ...data.table, players });
    setSetup(data.setup);
    setTotals(data.totals);
    setResumed(data.round);
    setView('round');
  };

  const start = (chosen) => {
    setError(null);
    const { board, enough, available } = drawBoard(chosen.players, {
      sharedOnly: chosen.sharedOnly, showsOff: chosen.showsOff ?? [], recent: readRecentDeals('aniturf'),
    });
    if (!enough) {
      // Setup already gates on this; reaching here means the roster changed
      // under it, so say the number rather than failing silently.
      setError(`Only ${available} characters to draw from, and the board needs ${CELLS}.`);
      return;
    }
    rememberDealt('aniturf', board.map((c) => c.id));
    setTable(chosen);
    setSetup({
      board,
      teams: chosen.teams,
      clueGivers: chosen.clueGivers,
      toFind: chosen.toFind,
      rivals: chosen.rivals,
      startTeam: pickStartTeam(),
    });
    setFinished(null);
    setResumed(null);
    setRoundKey((k) => k + 1);
    setView('round');
    callMatch();
  };

  const handleFinish = useCallback((game) => {
    clear();
    setFinished(game);
    setTotals((t) => applyWin(t, game));
    setView('results');
  }, [clear]);

  const body = () => {
    if (view === 'round' && setup) {
      return (
        <LocalRound
          key={roundKey}
          setup={setup}
          players={table.players}
          resumed={resumed}
          onProgress={handleProgress}
          onFinish={handleFinish}
        />
      );
    }
    if (view === 'results' && finished) {
      return (
        <AniTurfResults
          game={finished}
          players={table.players}
          totalScores={totals}
          // Same teams, the next clue-giver on each, a fresh board and key.
          onPlayAgain={() => start({ ...table, clueGivers: rotateGivers(table.teams, table.clueGivers) })}
          onChangeTeams={() => setView('setup')}
        />
      );
    }
    return (
      <AniTurfSetup
        // Remounted from `table` on the way back, so the couch and its teams
        // are still seated; the totals carry on, as Play again's do.
        initial={table}
        onStart={start}
        error={error}
        onBack={onBack}
      />
    );
  };

  return (
    <TablePortraits players={view === 'setup' ? null : table?.players}>
      <>
        <HubButton onClick={onExit} confirm={leave} />
        {offer && view === 'setup' && <ResumePrompt players={offer.players} onResume={resume} onDiscard={clear} />}
        {body()}
      </>
    </TablePortraits>
  );
}
