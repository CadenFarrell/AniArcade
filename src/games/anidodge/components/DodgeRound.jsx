import { useState } from 'react';
import HostNext from '../../../shared/components/HostNext';
import RoundSplit from '../../../shared/components/RoundSplit';
import PlayerRow from '../../../shared/components/PlayerRow';
import RoundHeader from '../../../shared/components/RoundHeader';
import ResultImpact from '../../../shared/components/ResultImpact';
import Handoff from '../../../shared/components/Handoff';
import LocalClock from '../../../shared/components/LocalClock';
import { TypedEntry } from '../../../shared/components/AnswerEntry';
import { StartBar } from '../../../shared/components/SetupLayout';
import Lives from '../../../shared/showGuess/Lives';
import { Backdrop, Banner, Button, Card, Screen, TimerBar } from '../../../shared/ui';
import { promptText } from '../answers';
import { REASONS, answererIds, caughtIn, challengeable, isTurns, nextTurn, pendingIds, seatIds } from '../rules';
import AnswerBoard from './AnswerBoard';
import PromptPanel from './PromptPanel';

// One round, on any device — the screen local play and every phone in a room
// both draw. It holds no game state of its own: the phase says what is on
// screen.
//
// `youId` is this phone's seat online, null locally. Locally the answer phase
// is pass-the-device: the next player due is handed the device (`Handoff`,
// "Start my clock"), types where nobody can see, and their own clock runs
// from that tap; the board shows nothing of anyone's answer until the reveal.
//
// Every handler takes the acting player's id first; the online hook ignores it.
export default function DodgeRound({
  game, players, index, youId = null, clock = null, departedIds = [], activeIds = null,
  onLock, onTimeOut, onPick, onWrite, onRule, onChallenge, onTakeIt, onSettle = null, onNext,
}) {
  const local = !youId;
  const nameOf = (id) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const who = (id) => (youId && id === youId ? 'You' : nameOf(id));
  const judgeName = nameOf(game.judgeId);
  const { phase, result } = game;
  const due = answererIds(game, activeIds);
  const turns = isTurns(game);
  const nextAt = turns ? nextTurn(game, activeIds) : null;
  const nextJudge = nextAt == null ? null : game.judges[nextAt];
  const seat = local && phase === 'answer' ? due.find((id) => !game.submitted[id]) ?? null : null;
  const iAnswer = !local && phase === 'answer' && due.includes(youId);
  const roundKey = `${game.id}:${game.round}`;

  let title;
  let hint = null;
  if (phase === 'prompt') {
    title = game.mode === 'write' ? 'The Judge Writes' : game.mode === 'pick' ? 'The Judge Picks' : 'Next Prompt';
  } else if (phase === 'answer') {
    if (local) title = seat ? `${nameOf(seat)}'s Turn` : 'Answers In';
    else title = iAnswer && !game.submitted[youId] ? 'Your Answer' : 'Waiting for Answers';
    const waiting = due.filter((id) => !game.submitted[id]).length;
    hint = waiting ? `${due.length - waiting} of ${due.length} locked in.` : 'Everyone is in.';
  } else if (phase === 'review') {
    title = 'The Reveal';
    hint = pendingIds(game).length ? 'Decide on the answers the game doesn’t know.' : null;
  } else {
    const lost = Object.keys(result?.lost ?? {});
    title = result?.wipe ? 'Doesn’t Count' : Object.values(result?.lost ?? {}).includes('caught') ? 'Caught!' : lost.length ? 'Round Over' : 'Clean Escape';
  }

  let panel;
  if (phase === 'prompt') {
    panel = (
      <PromptPanel
        game={game}
        index={index}
        mine={local ? true : youId === game.judgeId}
        judgeName={judgeName}
        onPick={(i) => onPick(game.judgeId, i)}
        onWrite={(text) => onWrite(game.judgeId, text)}
      />
    );
  } else if (phase === 'answer') {
    if (local && seat) {
      panel = (
        <LocalAnswer
          key={`${roundKey}:${seat}`}
          player={players.find((p) => p.id === seat)}
          isJudge={seat === game.judgeId}
          turns={turns}
          ms={game.answerMs}
          onLock={(text) => onLock(seat, text)}
          onTimeOut={() => onTimeOut(seat)}
        />
      );
    } else if (iAnswer && !game.submitted[youId]) {
      panel = (
        <OnlineAnswer
          key={roundKey}
          isJudge={youId === game.judgeId}
          turns={turns}
          clock={clock}
          onLock={(text) => onLock(youId, text)}
        />
      );
    } else {
      panel = (
        <Card padding="lg" className="mb-4 text-center">
          <p className="text-lg text-fg-body">
            {iAnswer ? 'Locked in. Waiting for everyone else…' : 'Waiting for the answers…'}
          </p>
          {!local && clock && game.deadlineAt != null && (
            <TimerBar className="mt-4" secondsLeft={clock.secondsLeft} fraction={clock.fraction} label="Time to answer" />
          )}
        </Card>
      );
    }
  } else if (phase === 'review') {
    const pending = pendingIds(game).length;
    const waitingOn = local ? [] : Object.keys(game.answers).filter((id) => challengeable(game, id) && !game.fair[id]
      && (!activeIds || activeIds.includes(id)));
    panel = (
      <>
        {!local && pending > 0 && (
          <p className="mb-3 text-center text-sm text-fg-helper">
            Vote on each answer the game doesn’t know. It counts if at least half say yes.
          </p>
        )}
        <AnswerBoard
          game={game}
          players={players}
          youId={youId}
          activeIds={activeIds}
          voterId={youId}
          onRule={(id, accept) => onRule(youId, id, accept)}
          onChallenge={(id) => onChallenge(id)}
          onTakeIt={local ? null : (id) => onTakeIt(id)}
          mayChallenge={(id) => local || id === youId}
        />
        <StartBar
          width="split"
          ready={pending === 0}
          status={pending
            ? `${pending} answer${pending === 1 ? '' : 's'} for the table to decide.`
            : waitingLine(waitingOn, youId, nameOf)}
        >
          {local && (
            <Button variant="primary" size="lg" disabled={pending > 0} onClick={onSettle}>Continue</Button>
          )}
        </StartBar>
      </>
    );
  } else {
    panel = (
      <>
        <Card padding="lg" className="mb-4 text-center">
          <p className="text-lg text-fg-body">{outcomeLine(game, who)}</p>
        </Card>
        <AnswerBoard game={game} players={players} youId={youId} lost={result?.lost} />
        <StartBar width="split" ready status={result?.over ? 'That was the last round.' : nextJudge ? `Next: ${nextJudge === youId ? 'you judge' : `${nameOf(nextJudge)} judges`}.` : 'Next: a narrower prompt.'}>
          <HostNext readyKey={game.round} variant="primary" size="lg" onClick={onNext}>{result?.over ? 'See results' : 'Next round'}</HostNext>
        </StartBar>
      </>
    );
  }

  // Online each dodger's phone lands its own ✓/✗; locally the table reads the
  // board, which names several people at once.
  // Taking turns, the judge's lands too: catching somebody is their point.
  const mineLost = result?.lost?.[youId];
  const caughtSome = caughtIn(result?.lost).length > 0;
  const turnImpact = !youId || !game.order.includes(youId) ? null
    : youId === game.judgeId ? (caughtSome ? 'correct' : null)
      : (mineLost ? 'wrong' : 'correct');
  const impact = turns ? (phase === 'outcome' ? turnImpact : null) : phase === 'outcome' && youId && youId !== game.judgeId && !result?.wipe && game.order.includes(youId)
    && (result?.lost?.[youId] || (game.lives?.[youId] ?? 0) > 0)
    ? (mineLost ? 'wrong' : 'correct')
    : null;
  const outIds = turns ? [] : game.order.filter((id) => (game.lives?.[id] ?? 0) <= 0);

  return (
    <>
      <Backdrop />
      <ResultImpact result={impact} eventKey={impact ? roundKey : null} />
      <Screen width="split" className={phase === 'review' || phase === 'outcome' ? 'pb-36!' : ''}>
        <RoundSplit
          left={(
            <>
              <PlayerRow
                players={seatIds(game).map((id) => players.find((p) => p.id === id) ?? { id, name: nameOf(id) })}
                activeId={seat}
                youId={youId}
                dimIds={[...departedIds, ...outIds]}
                label={turns ? 'Scores' : 'Lives'}
                score={turns ? (p) => game.scores?.[p.id] ?? 0 : undefined}
                status={(p) => {
                  if (departedIds.includes(p.id)) return <Tag>left</Tag>;
                  if (p.id === game.judgeId) return <Tag>judge</Tag>;
                  if (phase === 'answer' && game.submitted[p.id]) return <Tag>in</Tag>;
                  if (turns) return null;
                  return <Lives count={game.lives?.[p.id] ?? 0} className="text-pop-red" />;
                }}
              />
              <RoundHeader title={title} tag={turns ? `Round ${game.round + 1} of ${game.judges.length}` : `Round ${game.round + 1}`} hint={hint} />
              <Card padding="lg" className="mb-5 text-center">
                {turns && (
                  <p className="mb-1 text-sm text-fg-helper">
                    {youId === game.judgeId ? 'You judge this round' : `${judgeName} judges this round`}
                    {nextJudge ? `, then ${nextJudge === youId ? 'you' : nameOf(nextJudge)}` : ''}.
                  </p>
                )}
                <p className="font-display text-sm font-bold text-fg-helper">
                  {youId && youId === game.judgeId ? 'Name one the others will say' : 'Name one, just not the judge’s'}
                </p>
                <p className="font-display text-2xl font-bold leading-tight text-fg-strong [overflow-wrap:anywhere] sm:text-3xl">
                  {game.rung ? promptText(game.rung) : phase === 'prompt' ? '…' : 'This round could not be loaded'}
                </p>
              </Card>
            </>
          )}
        >
          {panel}
        </RoundSplit>
      </Screen>
    </>
  );
}

function outcomeLine(game, who) {
  const { result } = game;
  if (!result) return '';
  if (isTurns(game)) return pointsLine(game, who);
  if (result.wipe) return 'That would knock everyone out, so this round doesn’t count.';
  const lost = Object.entries(result.lost ?? {});
  const judgeLine = result.judgeValid ? '' : ' The judge’s answer didn’t count, so nobody was caught.';
  if (!lost.length) return `Nobody lost a life.${judgeLine}`;
  const lines = lost.map(([id, why]) => `${who(id)}: ${REASONS[why].toLowerCase()}`);
  // "You" goes first, so it is never a capital in mid-sentence, and takes "are".
  const outs = lost.filter(([id]) => (game.lives?.[id] ?? 0) <= 0).map(([id]) => who(id))
    .sort((a, b) => (b === 'You') - (a === 'You'));
  const verb = outs.length === 1 && outs[0] !== 'You' ? 'is' : 'are';
  return `${lines.join('. ')}.${outs.length ? ` ${outs.join(' and ')} ${verb} out.` : ''}${judgeLine}`;
}

// Taking turns: who scored, and what for. The board under it says why each of
// the others did not.
function pointsLine(game, who) {
  const { result } = game;
  const caught = caughtIn(result.lost).length;
  const safe = game.order.filter((id) => id !== game.judgeId && game.answers[id] && !result.lost?.[id])
    .map(who).sort((a, b) => (b === 'You') - (a === 'You'));
  const judge = who(game.judgeId);
  const judgeLine = !result.judgeValid
    ? 'The judge’s answer didn’t count, so nobody was caught.'
    : caught ? `${judge} caught ${caught} and ${judge === 'You' ? 'score' : 'scores'} ${caught}.` : `${judge} caught nobody.`;
  const safeLine = !safe.length ? 'No dodger scored.'
    : `${safe.join(', ')} ${safe.length === 1 && safe[0] !== 'You' ? 'scores' : 'score'} 1${safe.length > 1 ? ' each' : ''}.`;
  return `${judgeLine} ${safeLine}`;
}

// Whose answer was marked wrong and is still theirs to argue. Your own comes
// first: it names the two buttons that are waiting on you.
function waitingLine(waitingOn, youId, nameOf) {
  if (!waitingOn.length) return 'All decided.';
  if (waitingOn.includes(youId)) return 'Your answer was marked wrong. Press Challenge or Fair enough.';
  return `Waiting for ${waitingOn.map(nameOf).join(', ')} to accept or challenge being marked wrong.`;
}

// One local player's turn at the device: the handoff, then their answer
// under their own clock. A refusal (the judge only) keeps the box open.
function LocalAnswer({ player, isJudge, turns, ms, onLock, onTimeOut }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(null);
  if (!ready) {
    return (
      <Handoff
        className="mb-4"
        compact
        player={player}
        note="Type your answer where nobody can see. Your clock starts when you press it."
        cta="Start my clock"
        onReady={() => setReady(true)}
      />
    );
  }
  return (
    <Card padding="lg" className="mb-4">
      <LocalClock ms={ms} onExpire={onTimeOut} label="Time to answer" />
      <AnswerHelp isJudge={isJudge} turns={turns} />
      {error && <Banner tone="warning" className="mb-3">{error}</Banner>}
      <TypedEntry onSubmit={(text) => setError(onLock(text))} placeholder="Type your answer…" />
    </Card>
  );
}

function OnlineAnswer({ isJudge, turns, clock, onLock }) {
  const [error, setError] = useState(null);
  return (
    <Card padding="lg" className="mb-4">
      {clock && <TimerBar className="mb-4" secondsLeft={clock.secondsLeft} fraction={clock.fraction} label="Time to answer" />}
      <AnswerHelp isJudge={isJudge} turns={turns} />
      {error && <Banner tone="warning" className="mb-3">{error}</Banner>}
      <TypedEntry
        disabled={Boolean(clock?.expired)}
        onSubmit={async (text) => setError(await onLock(text))}
        placeholder="Type your answer…"
      />
    </Card>
  );
}

function AnswerHelp({ isJudge, turns }) {
  const judge = turns ? 'You score a point for each player who matches you.' : 'Anyone who matches you loses a life.';
  const dodge = turns ? 'you don’t score' : 'you lose a life';
  return (
    <p className="mb-3 text-sm text-fg-helper">
      {isJudge
        ? `You’re the judge. Name what you think the others will say. ${judge}`
        : `Name anything that fits. If the judge says it too, or you pass, ${dodge}.`}
    </p>
  );
}

function Tag({ children }) {
  return (
    <span className="font-display text-[0.625rem] font-bold text-fg-helper">{children}</span>
  );
}
