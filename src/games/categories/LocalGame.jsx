import { useState } from 'react';
import AniTagSetup from './components/AniTagSetup';
import LocalSession from './components/LocalSession';
import AniTagResults from './components/AniTagResults';
import { useSavedRound } from '../../shared/hooks/useSavedGame';
import ResumePrompt from '../../shared/components/ResumePrompt';
import { HubButton } from '../../shared/ui';
import TablePortraits from '../../shared/components/TablePortraits';
import { useMatchCall } from '../../shared/components/matchCall';

// Single-device pass-and-play. A thin view-router, the same shape as
// src/games/wavelength/LocalGame.jsx: it holds a `view` string and hands the
// work to dumb screens from components/.
export default function LocalGame({ onExit, onBack }) {
  const callMatch = useMatchCall();
  const [view, setView] = useState('setup'); // setup | playing | results
  // { players, rounds, proposalCap, categoryPool, categorySource, useCustom, opinionCategories, hints }
  const [game, setGame] = useState(null);
  const { offer, clear, leave, onProgress, resume, quit } = useSavedRound('anitag', game, setGame);
  const [totals, setTotals] = useState({});
  // The session's round lines, for the final screen's awards.
  const [log, setLog] = useState([]);
  // A one-round session's round, which the final screen shows.
  const [explain, setExplain] = useState(null);
  // Bumped per session so LocalSession remounts and re-deals rather than reusing
  // a hook whose lazy initializers have already run.
  const [sessionKey, setSessionKey] = useState(0);

  const start = (settings) => {
    // Play again passes the finished `game` back in: not its resumed round.
    setGame({ ...settings, resumed: null });
    setTotals({});
    setLog([]);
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
          proposalCap={game.proposalCap}
          categoryPool={game.categoryPool}
          categorySource={game.categorySource}
          useCustom={game.useCustom !== false}
          opinionCategories={game.opinionCategories === true}
          hints={game.hints !== false}
          onFinish={(totalScores, lines = [], rows = null) => {
            clear(); setTotals(totalScores); setLog(lines); setExplain(rows); setView('results');
          }}
          onQuit={toSetup}
        />
      );
    }

    if (view === 'results' && game) {
      return (
        <AniTagResults
          players={game.players}
          totalScores={totals}
          log={log}
          explain={explain}
          onPlayAgain={() => start(game)}
          onBack={toSetup}
        />
      );
    }

    return <AniTagSetup onStart={start} onBack={onBack} />;
  };

  // Every local screen sits under one fixed "Hub" button rather than carrying
  // its own way out, so the exit never moves between views.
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
