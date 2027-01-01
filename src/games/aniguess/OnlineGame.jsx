import { useState, useEffect, useRef } from 'react';
import { useRoom } from './hooks/useRoom';
import { earlierCharacters } from './utils/characterPool';
import { castmates, isCorrectGuess } from './utils/guessMatch';
import { buildWhoIsWho } from './utils/whoIsWho';
import { roundComplete } from './rules';
import { agreedPick } from '../../shared/utils/pickBoard';
import RoomSetup from '../../shared/components/RoomSetup';
import descriptor from './index';
import { countCharacters } from '../../shared/utils/profileStats';
import OnlineLobby from './components/OnlineLobby';
import OnlineCharacterAssignment from './components/OnlineCharacterAssignment';
import CharacterReveal from './components/CharacterReveal';
import RevealReady from './components/RevealReady';
import OnlineGameScreen from './components/OnlineGameScreen';
import OnlineAnswererView from './components/OnlineAnswererView';
import CorrectGuessScreen from './components/CorrectGuessScreen';
import RoundEnd from './components/RoundEnd';
import Leaderboard from './components/Leaderboard';
import WaitingScreen from '../../shared/components/WaitingScreen';
import RoomShell from '../../shared/components/RoomShell';
import { useSoundCue } from '../../shared/hooks/useSoundCue';
import { useHeldCue } from '../../shared/hooks/useStepCues';
import { answerLeft, answerSounds } from '../../shared/services/moments';
import { HubButton } from '../../shared/ui';
import ResultImpact from '../../shared/components/ResultImpact';


export default function OnlineGame({ onBack, onExit }) {
  const room = useRoom();
  const [revealCharacter, setRevealCharacter] = useState(null);
  const [whoIsWho, setWhoIsWho] = useState([]);
  const [resolving, setResolving] = useState(false);

  // Fetch the character to reveal — only devices that AREN'T the assignee are
  // permitted to read it (enforced server-side by database.rules.json).
  useEffect(() => {
    if (room.view !== 'reveal' || room.isMyAssignmentTurn || !room.assignmentPlayer) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- a hidden character must not outlive its reveal
      setRevealCharacter(null);
      return;
    }
    let cancelled = false;
    room.readAssignment(room.assignmentPlayer.id).then((c) => {
      if (!cancelled) setRevealCharacter(c);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.view, room.assignmentPlayer?.id, room.isMyAssignmentTurn]);

  // Every other player's character, fetched once when the round's game phase
  // starts. Remote players can't lean over and check a shared screen the way
  // local pass-and-play allows, and a round can run for many turns — so both
  // the pinned "whose turn it is" card and the Who-is-who recap read from here.
  // This device's own player is deliberately absent: database.rules.json denies
  // that read outright.
  // Assignments are fixed for the life of a round, so this doesn't need to
  // re-run per turn. gameSession gets a fresh object identity on every snapshot,
  // hence the player count rather than the array as a dep.
  useEffect(() => {
    if (room.view !== 'game' || !room.gameSession) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- last round's characters must not outlive it
      setWhoIsWho([]);
      return;
    }
    let cancelled = false;
    const players = room.gameSession.players;
    Promise.all(
      players
        .filter((p) => p.id !== room.myPlayerId)
        .map((p) => room.readAssignment(p.id).then((character) => [p.id, character]))
    ).then((pairs) => {
      if (cancelled) return;
      const byId = Object.fromEntries(pairs);
      // No lockedPositions: that only drives the local look-away gate, and this
      // list is rendered ungated.
      setWhoIsWho(buildWhoIsWho({
        players,
        characterFor: (id) => byId[id],
        excludePlayerId: room.myPlayerId,
      }));
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.view, room.roundNumber, room.myPlayerId, room.gameSession?.players?.length]);

  // When it's my turn I'm excluded from the list, so this correctly stays
  // null — OnlineGameScreen must never receive its own player's character.
  const guesserCharacter = whoIsWho.find((e) => e.playerId === room.currentGuesser?.id)?.character ?? null;

  // Assignment progress counts the players still here.
  const assignmentNumber = Math.max(
    1, room.activePlayers.findIndex((p) => p.id === room.assignmentPlayer?.id) + 1
  );

  // Auto-resolve a pending GUESS — no human decision needed, any non-guesser
  // device races to claim it via the transaction-guarded resolvePendingAction;
  // only one instance actually proceeds.
  useEffect(() => {
    if (room.view !== 'game' || room.isMyTurn) return;
    const pending = room.pendingAction;
    if (!pending || pending.resolved || (pending.kind !== 'guess' && pending.kind !== 'giveup')) return;

    let cancelled = false;
    (async () => {
      // Once resolvePendingAction() reports we claimed it, that claim itself
      // is durable ownership — do NOT bail out on `cancelled` past this
      // point. The transaction's own successful write updates room.pendingAction
      // (resolved: true), which re-fires this effect and flips `cancelled`
      // via the cleanup below almost immediately; checking it after the
      // claim would abort our own follow-through before it finishes.
      if (cancelled) return;
      const claimed = await room.resolvePendingAction();
      if (!claimed) return;
      // Past this line we own a pendingAction that is already marked resolved,
      // so every exit path must clear it — otherwise the guesser's device waits
      // on an answer that can never arrive.
      try {
        const character = await room.readAssignment(pending.askedBy);
        if (pending.kind === 'giveup') {
          await room.clearPendingAction();
          await room.handleGiveUp(character);
          return;
        }
        if (!character) {
          await room.clearPendingAction();
          return;
        }
        const correct = isCorrectGuess(
          character,
          pending.text,
          castmates(character, room.gameSession?.players?.find((p) => p.id === pending.askedBy)?.animeList),
        );
        const logEntry = { id: crypto.randomUUID(), type: 'guess', text: pending.text, correct };
        await room.clearPendingAction();
        if (correct) await room.handleCorrectGuess(logEntry, character);
        else await room.handleWrongGuess(logEntry, character);
      } catch {
        await room.clearPendingAction();
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.view, room.isMyTurn, room.pendingAction]);

  // Game sounds, from state — each phone sounds for ITS OWN result only, so a
  // room of phones does not chime at once for one player's answer:
  //  - the yes/no to the question I asked as it lands, and my wrong guess as
  //    the impact frame (lastOutcome carries whose action it was; `at` makes
  //    each one new);
  //  - my turn coming round — keyed on my own turn count, which moves on once
  //    per turn I take, so each new go pings once. It waits for the sound of
  //    an answer I just gave: with two players that answer IS what made it my
  //    turn, and the bright chime on top of a No sounded like a Yes;
  //  - a correct guess: CorrectGuessScreen's impact frame on the guesser's
  //    phone, the reveal sting on everyone else's, since the whole table is
  //    looking at that screen.
  const outcome = room.lastOutcome;
  const mine = outcome && outcome.playerId === room.myPlayerId;
  useSoundCue(
    mine && outcome.kind === 'question' ? (outcome.answer === 'Yes' ? 'correct' : 'wrong') : null,
    mine ? outcome.at : null,
  );
  const missImpact = (
    <ResultImpact result={mine && outcome.kind === 'guess' ? 'wrong' : null} eventKey={mine ? outcome.at : null} />
  );
  useHeldCue(
    'turn',
    room.view === 'game' && room.isMyTurn
      ? `${room.roundNumber}:${room.turnCounts?.[room.myPlayerId] ?? 0}`
      : null,
    answerLeft,
  );
  useSoundCue(
    room.lastLocked?.playerId === room.myPlayerId ? null : 'reveal',
    room.view === 'correctGuess' && room.lastLocked
      ? `${room.roundNumber}:${room.lastLocked.playerId}`
      : null,
  );

  // Everyone here approves the same pick: lock it in and go to the reveal. Any
  // device may, since the hook's transaction settles who does; the ref keeps each
  // to one try per pick, given back if the lock did not take.
  const lockingRef = useRef(null);
  const agreedId = room.isMyAssignmentTurn ? null : agreedPick(room.pickBoard, room.voterIds)?.id ?? null;
  const { lockInAssignment } = room;
  useEffect(() => {
    if (!agreedId || lockingRef.current === agreedId) return;
    lockingRef.current = agreedId;
    lockInAssignment().then((ok) => { if (!ok) lockingRef.current = null; });
  }, [agreedId, lockInAssignment]);

  if (!room.roomCode) {
    // Not in a room yet, so leaving costs nothing — no confirm.
    return (
      <>
        <HubButton onClick={onExit} />
        <RoomSetup
          game={descriptor}
          room={room}
          onBack={onBack}
          tone="purple"
          stat={(p) => `${countCharacters(p)} characters`}
        />
      </>
    );
  }



  const handleAnswerQuestion = async (answer) => {
    answerSounds();
    setResolving(true);
    try {
      const claimed = await room.resolvePendingAction();
      if (claimed) {
        const logEntry = { id: crypto.randomUUID(), type: 'question', text: claimed.text, answer };
        // Read now, while this device is the one resolving: if this was the
        // last of the guesser's final chances, the lock shows who they were.
        const character = await room.readAssignment(claimed.askedBy).catch(() => null);
        await room.clearPendingAction();
        await room.handleTurnComplete(logEntry, character);
      }
    } finally {
      setResolving(false);
    }
  };

  // Every in-room screen goes through RoomShell: the way out, the room code and
  // Leave in the top bar, and the connection banners.
  // The miss frame rides in the shell, because the guesser's turn has already
  // moved on (to somebody else's) by the time their wrong guess lands.
  const shell = (children, opts) => (
    <RoomShell room={room} onExit={onExit} seats={room.gameSession?.players?.map((p) => p.id)} {...opts}>{children}{missImpact}</RoomShell>
  );

  if (!room.view) {
    return shell(<WaitingScreen title="Loading room…" />);
  }

  if (room.view === 'setup') {
    return shell(<OnlineLobby room={room} />, { codeInPage: true });
  }

  if (room.view === 'assignment') {
    if (room.isMyAssignmentTurn) {
      return shell(
        <WaitingScreen
          title="The others are picking your character"
          subtitle="You’ll start guessing once everyone has one."
        />
      );
    }
    return shell(
      <OnlineCharacterAssignment
        guesser={room.assignmentPlayer}
        // The character pool comes from the players still here — "shared shows
        // only" shouldn't be narrowed by someone who has left.
        allPlayers={room.activePlayers}
        sharedShowsOnly={room.gameSession.settings.sharedShowsOnly}
        // RTDB drops an empty list, so a pick of none comes back absent.
        showsOff={room.gameSession.settings.showsOff ?? []}
        twoStepRandom={room.gameSession.settings.twoStepRandom}
        popular={room.gameSession.settings.pool === 'popular' ? room.gameSession.settings : null}
        earlier={earlierCharacters(room.roundHistory, room.assignmentPlayer?.id)}
        players={room.gameSession.players}
        pickBoard={room.pickBoard}
        voterCount={room.voterIds.length}
        myPlayerId={room.myPlayerId}
        onPropose={room.proposeCharacter}
        onApprove={room.approvePick}
        assignmentNumber={assignmentNumber}
        totalPlayers={room.activePlayers.length}
      />
    );
  }

  if (room.view === 'reveal') {
    if (room.isMyAssignmentTurn) {
      return shell(
        <WaitingScreen
          icon="check"
          title="Your character is picked"
          subtitle="The others are reading who you are."
        />
      );
    }
    const iAmReady = !room.revealWaiting.includes(room.myPlayerId);
    const readyBar = (
      <RevealReady
        ready={iAmReady}
        waiting={room.revealWaiting.map((id) => room.gameSession.players.find((p) => p.id === id)?.name)}
        onReady={room.markRevealReady}
      />
    );
    // Ready here too: a card this phone cannot load must not hold the table.
    if (!revealCharacter) {
      return shell(<WaitingScreen title="Loading character…">{readyBar}</WaitingScreen>);
    }
    return shell(
      <CharacterReveal
        character={revealCharacter}
        guesserName={room.assignmentPlayer.name}
        action={readyBar}
      />
    );
  }

  if (room.view === 'game') {
    if (room.isMyTurn) {
      return shell(
        <OnlineGameScreen
          guesser={room.currentGuesser}
          players={room.gameSession.players}
          lockedPositions={room.lockedPositions}
          questionLog={room.questionLogs[room.currentGuesser.id] || []}
          turnCount={room.turnCounts[room.currentGuesser.id] || 0}
          hasPeeked={room.hasPeeked}
          onPeek={room.handlePeek}
          onSubmitQuestion={(text) => room.submitPendingAction('question', text)}
          onSubmitGuess={(text) => room.submitPendingAction('guess', text)}
          pendingAction={room.pendingAction}
          lastOutcome={room.lastOutcome}
          onFixAnswer={room.fixAnswer}
          sharedShowsOnly={room.gameSession.settings.sharedShowsOnly ?? true}
          popular={room.gameSession.settings.pool === 'popular'}
          turnsLeft={room.turnsLeft}
          onGiveUp={() => room.submitPendingAction('giveup', '')}
          timerSeconds={room.gameSession.settings.timerEnabled ? room.gameSession.settings.timerSeconds : 0}
          turnKey={`${room.roundNumber}:${room.turnCounts[room.currentGuesser.id] || 0}`}
          onTimeout={() => room.handleTurnComplete({ id: crypto.randomUUID(), type: 'timer', text: "Time's up!" })}
        />
      );
    }
    return shell(
      <OnlineAnswererView
        guesser={room.currentGuesser}
        players={room.gameSession.players}
        lockedPositions={room.lockedPositions}
        turnsLeft={room.turnsLeft}
        myPlayerId={room.myPlayerId}
        guesserCharacter={guesserCharacter}
        whoIsWho={whoIsWho}
        questionLog={room.questionLogs[room.currentGuesser?.id] || []}
        myQuestionLog={room.questionLogs[room.myPlayerId] || []}
        turnCount={room.turnCounts[room.currentGuesser?.id] || 0}
        pendingAction={room.pendingAction}
        lastOutcome={room.lastOutcome}
        onFixAnswer={room.fixAnswer}
        onAnswer={handleAnswerQuestion}
        onUnsure={() => room.markUnsure(room.pendingAction?.id)}
        resolving={resolving}
      />
    );
  }

  if (room.view === 'correctGuess' && room.lastLocked) {
    return shell(
      <CorrectGuessScreen
        lastLocked={room.lastLocked}
        lockedPositions={room.lockedPositions}
        mine={room.lastLocked.playerId === room.myPlayerId}
        readyKey={room.roundNumber}
        onContinue={() => {
          // Everyone still here has been placed. Counting lockedPositions
          // against the full roster would hold the round open for a player who
          // left and will never be locked.
          if (roundComplete(room.lockedPositions, room.activePlayers)) {
            room.finishRound(room.lockedPositions);
          } else {
            room.setView('game');
          }
        }}
      />
    );
  }

  if (room.view === 'roundEnd') {
    return shell(
      <RoundEnd
        players={room.gameSession.players}
        lockedPositions={room.lockedPositions}
        roundNumber={room.roundNumber}
        rounds={room.gameSession.settings?.rounds ?? 0}
        totalScores={room.totalScores}
        departedIds={room.departedIds}
        isHost={room.isHost}
        hostName={room.hostName}
        onNewRound={room.handleNewRound}
        onEndSession={room.handleEndSession}
      />
    );
  }

  if (room.view === 'leaderboard') {
    return shell(
      <Leaderboard
        players={room.gameSession.players}
        totalScores={room.totalScores}
        roundNumber={room.roundNumber}
        roundHistory={room.roundHistory}
        rounds={room.gameSession.settings?.rounds ?? 0}
        departedIds={room.departedIds}
        // The host takes the table back to the lobby for a rematch; a guest
        // waits for them (the bar says so) rather than holding a button that
        // could only ever leave.
        onPlayAgain={room.isHost ? room.returnToLobby : null}
        onEditLists={() => { room.leaveRoom(); onBack(); }}
      />,
      // The final results: the host may take the table on to another game.
      { nextGame: true },
    );
  }

  return shell(<WaitingScreen title="Loading…" />);
}
