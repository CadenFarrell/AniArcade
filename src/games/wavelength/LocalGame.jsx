import { useState } from 'react';
import WavelengthSetup from './components/WavelengthSetup';
import LocalSession from './components/LocalSession';
import WavelengthResults from './components/WavelengthResults';
import { isTeamGame } from './rules';
import { useSavedRound } from '../../shared/hooks/useSavedGame';
import ResumePrompt from '../../shared/components/ResumePrompt';
import { HubButton } from '../../shared/ui';
import TablePortraits from '../../shared/components/TablePortraits';
import { useMatchCall } from '../../shared/components/matchCall';

// Single-device pass-and-play. A thin view-router, the same shape as
// src/games/anifake/LocalGame.jsx: it holds a `view` string and hands the work
// to dumb screens from components/.
export default function LocalGame({ onExit, onBack }) {
  const callMatch = useMatchCall();
  const [view, setView] = useState('setup'); // setup | playing | results
  // { players, rounds, mode, cardPool, sharedOnly }
  const [game, setGame] = useState(null);
  const { offer, clear, leave, onProgress, resume, quit } = useSavedRound('aniwave', game, setGame);
  const [totals, setTotals] = useState({});
  const [log, setLog] = useState([]);
  // Bumped per session so LocalSession remounts and re-deals rather than reusing
  // a hook whose lazy initializers have already run.
  const [sessionKey, setSessionKey] = useState(0);

  const start = (settings) => {
    // Play again passes the finished `game` back in: not its resumed round.
    setGame({ ...settings, resumed: null });
    setTotals({});
    setSessionKey((k) => k + 1);
    setView('playing');
    callMatch();
  };

  const toSetup = () => { quit(); setView('setup'); };

  const body = () => {
    if (view === 'playing' && game) {
      return (
        <LocalSession
          key={sessionKey}
          resumed={game.resumed}
          onProgress={onProgress}
          players={game.players}
          rounds={game.rounds}
          mode={game.mode}
          cardPool={game.cardPool}
          sharedOnly={game.sharedOnly}
          showsOff={game.showsOff ?? []}
          onFinish={(totalScores, roundLog) => { clear(); setTotals(totalScores); setLog(roundLog ?? []); setView('results'); }}
          onQuit={toSetup}
        />
      );
    }

    if (view === 'results' && game) {
      return (
        <WavelengthResults
          players={game.players}
          totalScores={totals}
          log={log}
          team={isTeamGame(game.players.map((p) => p.id))}
          onPlayAgain={() => start(game)}
          onBack={toSetup}
        />
      );
    }

    return <WavelengthSetup onStart={start} onBack={onBack} />;
  };

  // Every local screen sits under one fixed "Hub" button rather than carrying
  // its own way out, so the exit never moves between views — and the pass
  // screens inside LocalSession get a way out at all.
  // Faces shared out once for the whole table (see TablePortraits), so the turn
  // strip, the pass-the-device panel and the results all match the setup slots.
  return (
    <TablePortraits players={game?.players}>
      <>
        <HubButton onClick={onExit} confirm={leave} />
        {offer && view === 'setup' && (
          <ResumePrompt
            players={offer.players}
            onResume={() => { if (resume()) setView('playing'); }}
            onDiscard={clear}
          />
        )}
        {body()}
      </>
    </TablePortraits>
  );
}
