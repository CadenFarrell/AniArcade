import { useState, useMemo } from 'react';
import TurnTracker from './TurnTracker';
import LastOutcomeBanner from './LastOutcomeBanner';
import QuestionLog from './QuestionLog';
import PeekPanel from './PeekPanel';
import { normalizeTitle } from '../../../shared/utils/ranking';
import RoundSplit from '../../../shared/components/RoundSplit';
import { asQuestion } from '../utils/asQuestion';
import { rankSuggestions } from '../../../shared/utils/guessSuggest';
import { Avatar, Button, GhostButton, Input, Screen } from '../../../shared/ui';
import Combobox from '../../../shared/ui/Combobox';
import RoundHeader from '../../../shared/components/RoundHeader';
import TurnChoice from './TurnChoice';
import FinalChances from './FinalChances';
import GuessCost from './GuessCost';
import LocalClock from '../../../shared/components/LocalClock';

// The active guesser's device. Deliberately never receives the assigned
// character — only raw question/guess text ever leaves this device, sent via
// onSubmitQuestion/onSubmitGuess for a non-guesser device to resolve (see
// useRoom.js's submitPendingAction / OnlineAnswererView's resolvePendingAction).
export default function OnlineGameScreen({
  guesser,
  players,
  lockedPositions,
  questionLog,
  turnCount,
  hasPeeked,
  onPeek,
  onSubmitQuestion,
  onSubmitGuess,
  pendingAction,
  lastOutcome,
  onFixAnswer = null,
  sharedShowsOnly = true,
  // "Any popular show": no peek and no list suggestions, as on GameScreen.
  popular = false,
  // Final chances and the way out (FinalChances), as on the local screen.
  turnsLeft = null,
  onGiveUp = null,
  // The turn clock, 0 for none. This device's own clock, keyed on the turn:
  // only the guesser acts on it, and it is hidden — the turn's time stops —
  // while a question waits on the table, the local timer's pause.
  timerSeconds = 0,
  turnKey = '',
  onTimeout = null,
}) {
  const [mode, setMode] = useState('choose'); // choose | question | guess
  const [question, setQuestion] = useState('');
  const [guess, setGuess] = useState('');
  const [suggestions, setSuggestions] = useState([]);

  const allChars = useMemo(
    () => (popular ? [] : guesser.animeList.flatMap((a) => a.characters.map((c) => ({ name: c.name, series: a.title, imageUrl: c.imageUrl })))),
    [guesser.animeList, popular]
  );

  const peekList = useMemo(
    () => sharedShowsOnly
      ? guesser.animeList.filter((anime) => players.some((p) => p.id !== guesser.id && p.animeList.some((a) => normalizeTitle(a.title) === normalizeTitle(anime.title))))
      : guesser.animeList,
    [sharedShowsOnly, guesser, players]
  );

  // The last turn is a guess: an answer to a question would come too late to use.
  // Derived, not set, because this screen stays mounted between one player's
  // consecutive turns and may arrive here with the question box still open.
  const lastTurn = turnsLeft === 1;
  const shown = lastTurn ? 'guess' : mode;

  const waiting = pendingAction && pendingAction.askedBy === guesser.id && !pendingAction.resolved;

  const updateGuess = (val) => {
    setGuess(val);
    setSuggestions(rankSuggestions(allChars, val));
  };

  const submitQuestion = () => {
    const text = asQuestion(question);
    if (!text || waiting) return;
    onSubmitQuestion(text);
    setQuestion('');
  };

  const submitGuess = () => {
    if (!guess.trim() || waiting) return;
    setSuggestions([]);
    onSubmitGuess(guess.trim());
    setGuess('');
  };

  return (
    <Screen width="split">
      <RoundSplit
        left={(
          <>
            <TurnTracker players={players} currentPlayerId={guesser.id} lockedPositions={lockedPositions} />

            {/* "Ask something else" is done once the next question is waiting, and beside
                "Waiting for an answer…" it reads as an order to ask again. */}
            {!(waiting && lastOutcome?.kind === 'unsure') && (
              <LastOutcomeBanner
                outcome={lastOutcome}
                mine={lastOutcome?.playerId === guesser.id}
                onFix={lastOutcome?.playerId === guesser.id ? null : onFixAnswer}
              />
            )}

            <RoundHeader title="Your Turn" tag={`Turn ${turnCount + 1}`} hint={lastTurn ? 'Make your guess' : 'Ask one question or make a guess'}>
              {timerSeconds > 0 && !waiting && (
                <LocalClock
                  key={turnKey}
                  ms={timerSeconds * 1000}
                  label="Time left in this turn"
                  className=""
                  onExpire={() => onTimeout?.()}
                />
              )}
            </RoundHeader>

            <FinalChances turnsLeft={turnsLeft} onGiveUp={(mode === 'choose' || lastTurn) && !waiting ? onGiveUp : null} />
          </>
        )}
      >
        {/* Nobody else's character here: on your own turn the only one that
            matters is yours. The recap is on the answering screen. */}
        {!popular && <PeekPanel peekList={peekList} hasPeeked={hasPeeked} onPeek={onPeek} />}

        {waiting && (
          <p className="mb-5 text-center text-fg-helper">
            Waiting for an answer…
          </p>
        )}

        {shown === 'choose' && !waiting && (
          <TurnChoice onAsk={() => setMode('question')} onGuess={() => setMode('guess')} />
        )}

        {shown === 'question' && !waiting && (
          <div className="mb-5">
            <Input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitQuestion()}
              placeholder="Am I a main character?"
              aria-label="Your question"
              autoFocus
              className="mb-3 text-lg"
            />
            <div className="flex gap-3">
              <GhostButton onClick={() => { setMode('choose'); setQuestion(''); }}>
                ← Back
              </GhostButton>
              <Button
                variant="info"
                size="lg"
                className="flex-1"
                onClick={submitQuestion}
                disabled={!asQuestion(question)}
              >
                Ask
              </Button>
            </div>
          </div>
        )}

        {shown === 'guess' && !waiting && (
          <div className="mb-5">
            <Combobox
              value={guess}
              onChange={updateGuess}
              suggestions={suggestions}
              onSelect={(s) => { setGuess(s.name); setSuggestions([]); }}
              onSubmit={submitGuess}
              optionKey={(s) => `${s.series}-${s.name}`}
              renderOption={(s) => (
                <>
                  <Avatar src={s.imageUrl} size="sm" />
                  <div>
                    <p className="text-sm font-semibold text-fg-strong">{s.name}</p>
                    <p className="text-xs text-fg-subtle">{s.series}</p>
                  </div>
                </>
              )}
              placeholder="Character name"
              ariaLabel="Your guess"
              autoFocus
              className="mb-3"
            />
            <GuessCost lastTurn={lastTurn} />
            <div className="flex gap-3">
              {!lastTurn && (
                <GhostButton onClick={() => { setMode('choose'); setGuess(''); setSuggestions([]); }}>
                  ← Back
                </GhostButton>
              )}
              <Button
                variant="primary"
                size="lg"
                className="flex-1"
                onClick={submitGuess}
                disabled={!guess.trim()}
              >
                Guess
              </Button>
            </div>
          </div>
        )}

        <QuestionLog title="Your questions" entries={questionLog} />
      </RoundSplit>
    </Screen>
  );
}
