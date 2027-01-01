import LastOutcomeBanner from './LastOutcomeBanner';
import TurnTracker from './TurnTracker';
import QuestionLog from './QuestionLog';
import WhoIsWhoPanel from './WhoIsWhoPanel';
import { Avatar, Button, Card, Icon, Screen } from '../../../shared/ui';
import RoundSplit from '../../../shared/components/RoundSplit';
import SpeechBubble from '../../../shared/components/SpeechBubble';

// Shown on every device during 'game' phase except the current guesser's.
// Resolves pending questions via a button click (guesses are auto-resolved
// by OnlineGame, since there's nothing for a human to decide).
//
// Carries the context a remote answerer can't get by looking across the table:
// the guesser's assigned character (safe here — database.rules.json denies only
// the guesser's own device that read) and everything already asked this round.
export default function OnlineAnswererView({
  guesser, players = [], lockedPositions = [], turnsLeft = null, myPlayerId, guesserCharacter, whoIsWho = [], questionLog = [], myQuestionLog = [], turnCount = 0,
  pendingAction, lastOutcome, onFixAnswer = null, onAnswer, onUnsure, resolving,
}) {
  const live = pendingAction && !pendingAction.resolved;
  const unsure = Boolean(pendingAction?.unsure?.[myPlayerId]);
  // The pinned card already shows the guesser, so with two players the recap
  // would only repeat it.
  const others = whoIsWho.filter((e) => e.playerId !== guesser?.id);

  return (
    <Screen width="split">
      <RoundSplit
        left={(
          <>
            <TurnTracker players={players} currentPlayerId={guesser?.id} lockedPositions={lockedPositions} />

            {/* Stale once the new question is here, as on the asker's screen. */}
            {!(live && lastOutcome?.kind === 'unsure') && (
              <LastOutcomeBanner outcome={lastOutcome} onFix={lastOutcome?.playerId === myPlayerId ? null : onFixAnswer} />
            )}

            <div className="mb-6 text-center">
              <h2 className="font-display text-3xl font-extrabold text-fg-strong">
                {guesser?.name}&apos;s Turn
              </h2>
              <p className="mt-1 text-base text-fg-helper">
                {turnsLeft === 1 ? 'Last turn. They have to guess.'
                  : turnsLeft != null ? `${turnsLeft} turns left`
                    : `Turn ${turnCount + 1}`}
              </p>
            </div>

            {/* The character they're trying to work out — their own device never
                receives this. */}
            <Card padding="sm" className="mb-6 flex items-center gap-4">
              {guesserCharacter ? (
                <>
                  <Avatar src={guesserCharacter.imageUrl} size="md" />
                  <div className="min-w-0">
                    <p className="font-display text-xs text-fg-subtle">
                      {guesser?.name} is
                    </p>
                    <p className="truncate font-display text-xl font-extrabold text-fg-strong">
                      {guesserCharacter.name}
                    </p>
                    <p className="truncate text-sm text-fg-helper">{guesserCharacter.series}</p>
                  </div>
                </>
              ) : (
                <p className="text-base text-fg-subtle">Loading their character…</p>
              )}
            </Card>

            {/* The pinned card above covers the player being answered right now; this
                is for the ones whose turn will come back around. */}
            {others.length > 0 && <WhoIsWhoPanel entries={others} className="mb-6" />}
          </>
        )}
      >
        {!live && (
          <div className="py-8 text-center">
            <div className="mb-3 text-6xl text-fg-icon"><Icon name="hourglass" /></div>
            <p className="text-lg text-fg-helper">Waiting for a question or guess…</p>
          </div>
        )}

        {live && pendingAction.kind === 'question' && (
          <div className="mb-8 text-center">
            <SpeechBubble who={guesser?.name}>{pendingAction.text}</SpeechBubble>
            <div className="flex gap-4">
              <Button
                variant="success"
                size="xl"
                sound="correct"
                className="flex-1"
                onClick={() => onAnswer('Yes')}
                disabled={resolving}
              >
                <Icon name="check" /> Yes
              </Button>
              <Button
                variant="danger"
                size="xl"
                sound="wrong"
                className="flex-1"
                onClick={() => onAnswer('No')}
                disabled={resolving}
              >
                <Icon name="cross" /> No
              </Button>
            </div>
            <Button
              variant="neutral"
              size="lg"
              fullWidth
              className="mt-4"
              onClick={onUnsure}
              disabled={resolving || unsure}
            >
              {unsure ? 'Waiting for the others…' : 'Not sure'}
            </Button>
            <p className="mt-3 text-sm text-fg-subtle">
              The first Yes or No counts. If nobody is sure, {guesser?.name} asks again.
            </p>
          </div>
        )}

        {live && pendingAction.kind === 'guess' && (
          <p className="mb-8 text-center text-lg text-fg-body">
            Checking guess: &quot;{pendingAction.text}&quot;…
          </p>
        )}

        <QuestionLog title={`${guesser?.name}'s questions`} player={guesser} entries={questionLog} className="border-pop-purple" />

        {/* Yours, to think over while you wait (Caden's playtest, 2026-12-26).
            Folded and blue under the guesser's purple, so the two never read as
            one list. Nothing here is news: your own turns showed you all of it. */}
        {myQuestionLog.length > 0 && (
          <QuestionLog
            fold
            title={`Your questions (${myQuestionLog.length})`}
            player={players.find((p) => p.id === myPlayerId)}
            entries={myQuestionLog}
            className="mt-5 border-pop-blue"
          />
        )}
      </RoundSplit>
    </Screen>
  );
}
