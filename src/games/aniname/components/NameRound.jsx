import HostNext from '../../../shared/components/HostNext';
import RoundSplit from '../../../shared/components/RoundSplit';
import PlayerRow from '../../../shared/components/PlayerRow';
import RoundHeader from '../../../shared/components/RoundHeader';
import ResultImpact from '../../../shared/components/ResultImpact';
import Handoff from '../../../shared/components/Handoff';
import { StartBar } from '../../../shared/components/SetupLayout';
import { Backdrop, Button, Card, Screen, TimerBar } from '../../../shared/ui';
import CategoryPick from './CategoryPick';
import { answersFor, categoryText } from '../answers';
import { canJudge, currentCategory, judgesFor, missPoints, rightCount } from '../rules';
import AnswerList from './AnswerList';
import BidPanel from './BidPanel';
import NamingPanel from './NamingPanel';

// How many answers on record the reveal offers as "you could have said".
const SAMPLE = 12;

// One round, on any device — the screen local play and every phone in a room
// both draw. It holds no state of its own: the phase says what is on screen,
// and `canActAs(id)` says whether THIS device may move for that player
// (locally always — nothing in AniName is private, the device goes to whoever
// the heading names; online only for your own seat).
//
// `judgeAs` is who rules on pending answers from this device: online this
// phone's seat, locally any player but the namer (the table, in person).
//
// Every handler takes the acting player's id first; the online hook ignores it.
export default function NameRound({
  game, deal, players, index, clock, departedIds = [], youId = null, canActAs, judgeAs = null,
  pickClock = null, readyClock = null,
  onChoose, onBid, onPass, onName, onDone, onJudge, onNext, onBegin, onChallenge = null,
}) {
  const cat = currentCategory(game, deal);
  const nameOf = (id) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const who = (id) => (youId && id === youId ? 'You' : nameOf(id));
  const possessive = (id) => (youId && id === youId ? 'Your' : `${nameOf(id)}'s`);
  const { bid, phase, result } = game;
  const bidder = bid?.by ?? null;
  const roundKey = `${game.round}`;
  const lastRound = game.round + 1 >= game.rounds;
  const right = rightCount(game.answers);
  const ids = players.map((p) => p.id).filter((id) => !departedIds.includes(id));

  let title;
  let hint = null;
  if (phase === 'picking') {
    title = `${possessive(game.turnId)} Pick`;
    hint = 'They pick the category and bid first.';
    if (youId && game.turnId === youId) hint = 'Pick the category. You bid first.';
  } else if (phase === 'bidding') {
    title = `${possessive(game.turnId)} Bid`;
    hint = bid ? `Top bid: ${who(bid.by)}, ${bid.n}.` : 'No bid yet.';
  } else if (phase === 'naming') {
    title = `${possessive(bidder)} Turn`;
    hint = game.deadlineAt == null ? (youId ? `${bid.n} to name.` : 'Hand the device over.') : `${right} of ${bid.n} named.`;
  } else if (phase === 'review') {
    title = 'Table Decides';
    hint = `${right} of ${bid.n} right so far. ${youId === bidder ? 'The others decide' : 'Decide'} on the names the game doesn’t know.`;
  } else {
    title = result?.void ? 'Round Void' : result?.made ? 'Named Them!' : 'Fell Short';
  }

  const waiting = (text) => (
    <Card padding="lg" className="mb-4 text-center">
      <p className="text-lg text-fg-body">{text}</p>
    </Card>
  );

  let panel;
  if (phase === 'picking') {
    panel = canActAs(game.turnId)
      ? <CategoryPick key={roundKey} game={game} deal={deal} index={index} onChoose={(c) => onChoose(game.turnId, c)} />
      : waiting(`${nameOf(game.turnId)} is picking a category…`);
  } else if (phase === 'bidding') {
    panel = canActAs(game.turnId) ? (
      <BidPanel
        key={`${roundKey}:${game.turnId}:${bid?.n ?? 'open'}`}
        heading={youId ? 'Your bid' : `${nameOf(game.turnId)}, your bid`}
        bid={bid}
        onBid={(n) => onBid(game.turnId, n)}
        onPass={() => onPass(game.turnId)}
      />
    ) : waiting(`Waiting for ${nameOf(game.turnId)} to bid…`);
  } else if (phase === 'naming' && game.deadlineAt == null && youId) {
    // Online the namer says when, or READY_MS says it for them.
    const auto = readyClock?.secondsLeft > 0 ? ` It starts by itself in ${readyClock.secondsLeft}.` : '';
    panel = canActAs(bidder) ? (
      <Card padding="lg" className="mb-4 text-center">
        <p className="mb-4 text-lg text-fg-body">Your bid won. Start when you’re ready.{auto}</p>
        <Button variant="primary" size="xl" fullWidth onClick={() => onBegin(bidder)}>Start my clock</Button>
      </Card>
    ) : waiting(`Waiting for ${nameOf(bidder)} to start…`);
  } else if (phase === 'naming' && game.deadlineAt == null) {
    // The device goes to the namer first, and the minute starts when they say so.
    panel = (
      <Handoff
        className="mb-4"
        compact
        player={players.find((p) => p.id === bidder)}
        note={`${bid.n} to name. The clock starts when you press it.`}
        cta="Start my clock"
        onReady={() => onBegin(bidder)}
      />
    );
  } else if (phase === 'naming') {
    const mine = canActAs(bidder);
    panel = (
      <>
        {mine
          ? <NamingPanel key={roundKey} onName={(text) => onName(bidder, text)} onDone={() => onDone(bidder)} />
          : waiting(`${nameOf(bidder)} is naming…`)}
        <AnswerList
          answers={game.answers}
          onChallenge={mine && onChallenge ? (i) => onChallenge(bidder, i) : null}
        />
      </>
    );
  } else if (phase === 'review') {
    const mayJudge = judgeAs != null && canJudge(game, judgeAs, ids);
    // Online every judge votes and the majority decides (rules.tally), so the
    // list shows each pending name's count and this phone's own vote.
    const judges = judgesFor(game, ids);
    panel = (
      <>
        {!mayJudge && waiting(`The others are checking ${youId === bidder ? 'your' : `${nameOf(bidder)}’s`} answers…`)}
        {mayJudge && youId && judges.length > 1 && (
          <p className="mb-3 text-center text-sm text-fg-helper">
            Vote on each name. It counts if at least half say yes.
          </p>
        )}
        <AnswerList
          answers={game.answers}
          onJudge={mayJudge ? (i, accept) => onJudge(judgeAs, i, accept) : null}
          votes={youId ? { judges, me: judgeAs } : null}
        />
      </>
    );
  } else {
    panel = (
      <Reveal game={game} cat={cat} index={index} who={who}>
        {/* Pinned: under every answer and the "you could have said" list, the
            button sat a long scroll down. The Screen's pb-36 clears it. */}
        <StartBar width="split" ready status={lastRound ? 'That was the last round.' : 'Next: a new category.'}>
          <HostNext readyKey={game.round} variant="primary" size="lg" onClick={onNext}>
            {lastRound ? 'See results' : 'Next round'}
          </HostNext>
        </StartBar>
      </Reveal>
    );
  }

  // Online only the namer's phone lands the ✓/✗ (the sound rule in
  // .claude/rules/styling.md); locally the table's result is everyone's.
  const impact = phase === 'revealed' && result && !result.void && (!youId || result.by === youId)
    ? (result.made ? 'correct' : 'wrong')
    : null;

  return (
    <>
      <Backdrop />
      <ResultImpact result={impact} eventKey={impact ? roundKey : null} />
      <Screen width="split" className={phase === 'revealed' ? 'pb-36!' : ''}>
        <RoundSplit
          left={(
            <>
              <PlayerRow
                players={players}
                activeId={phase === 'bidding' || phase === 'picking' ? game.turnId : bidder}
                youId={youId}
                dimIds={departedIds}
                label="Scores"
                score={(p) => String(game.scores?.[p.id] ?? 0)}
                status={(p) => {
                  if (departedIds.includes(p.id)) return <Tag>left</Tag>;
                  if (phase === 'bidding' && game.passed[p.id]) return <Tag>out</Tag>;
                  if (bid?.by === p.id && phase !== 'revealed') return <Tag>bid {bid.n}</Tag>;
                  return null;
                }}
              />
              <RoundHeader title={title} tag={`Round ${game.round + 1}/${game.rounds}`} hint={hint}>
                {phase === 'picking' && game.pickBy != null && pickClock && (
                  <TimerBar secondsLeft={pickClock.secondsLeft} fraction={pickClock.fraction} label="Time to pick" />
                )}
                {phase === 'naming' && game.deadlineAt != null && clock && (
                  <TimerBar secondsLeft={clock.secondsLeft} fraction={clock.fraction} label="Time to name" />
                )}
              </RoundHeader>
              {phase !== 'picking' && <Card padding="lg" className="mb-5 text-center">
                <p className="font-display text-sm font-bold text-fg-helper">
                  {bid && phase !== 'bidding' ? `Name ${bid.n}` : 'How many can you name?'}
                </p>
                <p className="font-display text-2xl font-bold leading-tight text-fg-strong [overflow-wrap:anywhere] sm:text-3xl">
                  {cat ? categoryText(cat) : 'This round could not be loaded'}
                </p>
              </Card>}
            </>
          )}
        >
          {panel}
        </RoundSplit>
      </Screen>
    </>
  );
}

// What happened, the answers with their verdicts, and some of what the arcade
// had on record that nobody said — the "oh, of course" part of the round.
function Reveal({ game, cat, index, who, children }) {
  const { result } = game;
  const said = new Set(game.answers.filter((a) => a.verdict === 'right').map((a) => a.key));
  const known = cat && index ? [...answersFor(index, cat)].filter(([key]) => !said.has(key)) : [];
  let line;
  if (!result) line = null;
  else if (result.void) line = `${who(result.by)} left, so there are no points this round.`;
  else if (result.made) line = `${who(result.by)} named ${result.n} for ${result.n} points.`;
  else line = `${who(result.by)} named ${result.count} of ${result.n}. Everyone else +${missPoints(result.n)}.`;
  return (
    <>
      <Card padding="lg" className="mb-4 text-center">
        <p className="text-lg text-fg-body">{line}</p>
      </Card>
      <AnswerList answers={game.answers} fold />
      {known.length > 0 && (
        <section className="mb-5" aria-labelledby="aniname-known">
          <h3 id="aniname-known" className="mb-2 font-display text-sm font-bold text-fg-helper">
            Other right answers
          </h3>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-fg-body [overflow-wrap:anywhere]">
            {known.slice(0, SAMPLE).map(([key, label]) => <li key={key}>{label}</li>)}
            {known.length > SAMPLE && <li className="text-fg-helper">and {known.length - SAMPLE} more</li>}
          </ul>
        </section>
      )}
      {children}
    </>
  );
}

function Tag({ children }) {
  return (
    <span className="font-display text-[0.625rem] font-bold text-fg-helper">{children}</span>
  );
}
