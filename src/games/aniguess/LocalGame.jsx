import { useState } from 'react';
import { useAutoSeat } from '../../shared/hooks/useAutoSeat';
import { earlierCharacters } from './utils/characterPool';
import { MIN_PLAYERS, turnsLeft } from './rules';
import ListManager from '../../shared/components/ListManager';
import PlayerSetup from './components/PlayerSetup';
import CharacterAssignment from './components/CharacterAssignment';
import CharacterReveal from './components/CharacterReveal';
import GameScreen from './components/GameScreen';
import CorrectGuessScreen from './components/CorrectGuessScreen';
import RoundEnd from './components/RoundEnd';
import Leaderboard from './components/Leaderboard';
import { useGameSession } from './hooks/useGameSession';
import { useGameFlow, RESUMABLE_VIEWS } from './hooks/useGameFlow';
import { Button, GhostButton, HubButton, Icon, Modal } from '../../shared/ui';
import TablePortraits from '../../shared/components/TablePortraits';

function App({ onExit, onBack }) {
  const [view, setView] = useState('setup');
  const [listManagerProfile, setListManagerProfile] = useState(null);
  const [listManagerOrigin, setListManagerOrigin] = useState('setup');
  // The hub's profile joins the game already seated, and so does the rest of
  // the couch: last game's table, else enough to start (shared/utils/autoSeat.js).
  // Reading it in the initializer is safe: ProfileProvider resolves the
  // profiles from localStorage synchronously, so they are there on the very
  // first render.
  const { seat, remember } = useAutoSeat('aniguess', MIN_PLAYERS);
  const [setupPlayers, setSetupPlayers] = useState(seat);
  const { clearSession } = useGameSession();

  const {
    gameSession, setGameSession,
    assignmentIndex, assignments,
    lockedPositions, questionLogs, turnCounts,
    roundNumber, totalScores, roundHistory,
    showResumePrompt, handleResumeSession, handleDiscardSession,
    handleStartGame, handleCharacterAssigned, handleRevealDone,
    handleTurnComplete, handleCorrectGuess, handleWrongGuess, handleGiveUp,
    finishRound, handlePeek, handleNewRound, handleEndSession,
    lastTap, undoLastTap, fixAnswer,
    currentGuesser, currentAssignment, hasPeeked, lastLocked,
    assignmentPlayer, assignmentCharacter,
  } = useGameFlow({ view, setView });

  const handleProfileUpdated = (updatedProfile) => {
    // Keep the ListManager in sync so changes appear immediately
    setListManagerProfile(updatedProfile);
    // Keep setup player list in sync so edits appear without refresh
    setSetupPlayers((prev) => prev.map((p) => p.id === updatedProfile.id ? updatedProfile : p));
    if (gameSession) {
      const updatedPlayers = gameSession.players.map((p) =>
        p.id === updatedProfile.id ? updatedProfile : p
      );
      setGameSession({ ...gameSession, players: updatedPlayers });
    }
  };

  const handleGoToList = (profile) => {
    setListManagerProfile(profile);
    setListManagerOrigin(gameSession ? 'leaderboard' : 'setup');
    setView('listManager');
  };

  // Only guard the exit mid-game. Those are exactly the views useGameFlow
  // auto-saves, so the game really is waiting on the next visit.
  const exitConfirm = RESUMABLE_VIEWS.includes(view)
    ? 'Your game is saved. You can resume it next time.'
    : null;

  // Faces shared out once for the whole table (see TablePortraits), so the turn
  // strip, the pass-the-device panel and the results all match the setup slots.
  return (
    <TablePortraits players={gameSession?.players}>
      <div>
        <HubButton onClick={onExit} confirm={exitConfirm} />

        {/* Resume Prompt. Escape discards, as it always has — but not a stray
            backdrop click, which would throw away an unfinished game. */}
        {showResumePrompt && (
          <Modal onClose={handleDiscardSession} closeOnBackdrop={false} className="text-center">
            <div className="mb-4 text-6xl text-fg-strong"><Icon name="play" /></div>
            <h2 className="mb-3 font-display text-3xl font-extrabold text-fg-strong">Resume Game?</h2>
            <p className="mb-8 text-lg text-fg-body">
              You have an unfinished game. Pick up where you left off?
            </p>
            <div className="flex flex-col gap-3">
              <Button variant="success" size="lg" fullWidth onClick={handleResumeSession}>
                Resume Game
              </Button>
              <Button variant="neutral" size="lg" fullWidth onClick={handleDiscardSession}>
                Start Fresh
              </Button>
            </div>
          </Modal>
        )}

        {view === 'setup' && (
          <PlayerSetup onStartGame={(start) => { remember(start.players); handleStartGame(start); }} onGoToList={handleGoToList} players={setupPlayers} onPlayersChange={setSetupPlayers} onBack={onBack} />
        )}

        {view === 'listManager' && (
          <>
            {/* mt-20 clears the fixed top bar (Screen's own clearance); this row
                is the in-flow "← Back" + player switcher and would otherwise sit
                under it. */}
            <div className="flex flex-wrap items-center gap-3 mx-5 mb-0 mt-20 sm:mx-6">
              <GhostButton onClick={() => setView(listManagerOrigin)}>← Back</GhostButton>
              {/* Player switcher — shown when multiple players are available */}
              {gameSession && gameSession.players.length > 1 && (
                <div className="flex gap-2 flex-wrap">
                  {gameSession.players.map((p) => (
                    <Button
                      key={p.id}
                      size="sm"
                      variant={listManagerProfile?.id === p.id ? 'secondary' : 'neutral'}
                      onClick={() => setListManagerProfile(gameSession.players.find(pl => pl.id === p.id))}
                    >
                      {p.name}
                    </Button>
                  ))}
                </div>
              )}
            </div>
            <ListManager
              key={listManagerProfile?.id}
              profile={listManagerProfile}
              onProfileUpdated={handleProfileUpdated}
              // The header row above already clears the fixed top bar, so this
              // body only needs a small gap beneath it.
              className="pt-4"
            />
          </>
        )}

        {view === 'assignment' && gameSession && (
          <CharacterAssignment
            guesser={assignmentPlayer}
            allPlayers={gameSession.players}
            sharedShowsOnly={gameSession.settings.sharedShowsOnly}
            showsOff={gameSession.settings.showsOff ?? []}
            twoStepRandom={gameSession.settings.twoStepRandom}
            popular={gameSession.settings.pool === 'popular' ? gameSession.settings : null}
            onCharacterAssigned={handleCharacterAssigned}
            assignmentNumber={assignmentIndex + 1}
            totalPlayers={gameSession.players.length}
            earlier={earlierCharacters(roundHistory, assignmentPlayer?.id)}
          />
        )}

        {view === 'reveal' && assignmentCharacter && (
          <CharacterReveal
            character={assignmentCharacter.character}
            guesserName={assignmentPlayer.name}
            onStartQuestioning={handleRevealDone}
            isLastPlayer={assignmentIndex === gameSession.players.length - 1}
          />
        )}

        {/* GameScreen brings its own <Screen> shell now, so no outer wrapper. */}
        {view === 'game' && currentAssignment && (
          <GameScreen
            guesser={currentGuesser}
            character={currentAssignment.character}
            players={gameSession.players}
            assignments={assignments}
            lockedPositions={lockedPositions}
            questionLog={questionLogs[currentGuesser.id] || []}
            turnCount={turnCounts[currentGuesser.id] || 0}
            hasPeeked={hasPeeked}
            onPeek={handlePeek}
            onTurnComplete={handleTurnComplete}
            onCorrectGuess={handleCorrectGuess}
            onWrongGuess={handleWrongGuess}
            timerEnabled={gameSession.settings.timerEnabled}
            timerSeconds={gameSession.settings.timerSeconds}
            sharedShowsOnly={gameSession.settings.sharedShowsOnly ?? true}
            popular={gameSession.settings.pool === 'popular'}
            talkMode={gameSession.settings.talkMode ?? false}
            turnsLeft={turnsLeft({ gameSession, lockedPositions, turnCounts })}
            onGiveUp={handleGiveUp}
            lastTap={lastTap}
            onUndoTap={undoLastTap}
            onFixAnswer={fixAnswer}
          />
        )}

        {view === 'correctGuess' && lastLocked && (
          <CorrectGuessScreen
            lastLocked={lastLocked}
            lockedPositions={lockedPositions}
            // Set here only when a tap landed this: talk mode's "Got it!" or "Wrong".
            onUndo={gameSession.settings.talkMode && lastTap ? undoLastTap : null}
            onContinue={() => {
              if (lockedPositions.length >= gameSession.players.length) {
                finishRound(lockedPositions);
              } else {
                setView('game');
              }
            }}
          />
        )}

        {view === 'roundEnd' && gameSession && (
          <RoundEnd
            players={gameSession.players}
            lockedPositions={lockedPositions}
            roundNumber={roundNumber}
            rounds={gameSession.settings.rounds ?? 0}
            totalScores={totalScores}
            assignments={assignments}
            onNewRound={handleNewRound}
            onEndSession={handleEndSession}
          />
        )}

        {view === 'leaderboard' && gameSession && (
          <Leaderboard
            players={gameSession.players}
            totalScores={totalScores}
            roundNumber={roundNumber}
            roundHistory={roundHistory}
            onPlayAgain={() => {
              clearSession();
              setGameSession(null);
              // Back to the same starting state as a fresh visit, not to an empty
              // roster — otherwise "Play Again" quietly un-seats you.
              setSetupPlayers(seat());
              setView('setup');
            }}
            onEditLists={() => {
              setListManagerProfile(gameSession.players[0]);
              setView('listManager');
            }}
          />
        )}
      </div>
    </TablePortraits>
  );
}

export default App;
