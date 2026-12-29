import PlayerFace from '../../../shared/components/PlayerFace';
import { Icon, Mark } from '../../../shared/ui';
import { sameAnswer } from '../answers';
import { REASONS, challengeable, isTurns, judgesFor } from '../rules';

// The round's answers, side by side: the judge's first, then each dodger's,
// with the arcade's verdict and — the point of the game — whether it is the
// judge's answer. Right and wrong are Marks (✓/✗ with the word), never colour
// alone; a name the arcade does not know reads "Table decides".
//
// The controls are given per row, so local and online share one list:
//   `onRule(id, accept)`  the table's "Accept <name>’s “x”" / "Reject …" on a pending
//                         row (online a vote: `voterId` marks this phone's own,
//                         and a row is never voted on by its owner);
//   `onChallenge(id)`     "Challenge “x”" on a row the arcade marked wrong, and
//   `onTakeIt(id)`        "Fair enough", for the rows `mayChallenge(id)` allows;
//   `lost`                after the round: why each dodger lost a life, or got no point.
export default function AnswerBoard({
  game, players, youId = null, onRule = null, voterId = null, activeIds = null,
  onChallenge = null, onTakeIt = null, mayChallenge = () => false, lost = null,
}) {
  const ids = [game.judgeId, ...Object.keys(game.answers).filter((id) => id !== game.judgeId)];
  const judgeAnswer = game.answers[game.judgeId];
  const nameOf = (id) => (youId && id === youId ? 'You' : players.find((p) => p.id === id)?.name ?? 'Someone');
  return (
    <ol className="mb-5 divide-y-2 divide-ink border-y border-ink" aria-label="Answers">
      {ids.filter((id) => game.answers[id]).map((id) => {
        const a = game.answers[id];
        const judge = id === game.judgeId;
        const player = players.find((p) => p.id === id) ?? { id, name: nameOf(id) };
        const shown = a.label || a.text;
        // Whose answer, in every button's name: two seats giving the same
        // answer is the whole game, and "Accept “Luffy”" twice is two buttons
        // a screen reader cannot tell apart.
        const whose = player.name ? `${player.name}’s ` : '';
        const matches = !judge && a.text && sameAnswer(a, judgeAnswer);
        const judges = judgesFor(game, id, activeIds);
        const canRule = onRule && a.verdict === 'pending' && (!voterId || (voterId !== id && judges.includes(voterId)));
        const canChallenge = onChallenge && challengeable(game, id) && mayChallenge(id) && !game.fair[id];
        return (
          <li key={id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2.5">
            <PlayerFace player={player} />
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <span className="block font-display text-xs font-bold text-fg-helper">
                {nameOf(id)}{judge ? ' (the judge)' : ''}
              </span>
              <span className="font-bold text-fg-strong">{a.text ? shown : 'No answer'}</span>
              {a.text && a.label && a.label.toLowerCase() !== a.text.toLowerCase() && (
                <span className="text-sm text-fg-helper"> (typed “{a.text}”)</span>
              )}
              {a.why && a.verdict === 'wrong' && !['blank', 'table said no'].includes(a.why) && (
                <span className="block text-xs text-fg-helper">{a.why}</span>
              )}
              {a.verdict === 'pending' && a.why === 'challenged' && <span className="block text-xs text-fg-helper">Challenged</span>}
              {a.verdict === 'pending' && voterId && judges.length > 1 && (
                <span className="block text-xs text-fg-helper">
                  {judges.filter((j) => a.votes?.[j] != null).length} of {judges.length} voted
                </span>
              )}
              {lost?.[id] && <span className="block text-sm font-bold text-pop-red">{REASONS[lost[id]]}, {isTurns(game) ? 'no point' : 'loses a life'}</span>}
            </span>
            {matches && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-ink bg-pop-mauve px-1.5 py-0.5 font-display text-xs font-bold text-paper">
                <Icon name="target" /> Judge’s answer
              </span>
            )}
            {a.repeat ? <Tag>Repeat</Tag> : <Verdict answer={a} />}
            {canChallenge && (
              <span className="flex w-full gap-2 sm:w-auto">
                <button
                  type="button"
                  aria-label={`Challenge ${whose}“${shown}”`}
                  onClick={() => onChallenge(id)}
                  className="btn-pop focus-pop flex-1 border-ink bg-surface px-3 py-1.5 text-sm text-fg-strong sm:flex-none"
                >
                  Challenge
                </button>
                {onTakeIt && (
                  <button
                    type="button"
                    onClick={() => onTakeIt(id)}
                    className="btn-pop focus-pop flex-1 border-ink bg-surface px-3 py-1.5 text-sm text-fg-strong sm:flex-none"
                  >
                    Fair enough
                  </button>
                )}
              </span>
            )}
            {canRule && (
              <span className="flex w-full gap-2 sm:w-auto">
                <button
                  type="button"
                  aria-label={`Accept ${whose}“${shown}”`}
                  aria-pressed={voterId ? a.votes?.[voterId] === true : undefined}
                  onClick={() => onRule(id, true)}
                  className="btn-pop focus-pop flex-1 border-ink bg-pop-lime px-3 py-1.5 text-sm text-paper sm:flex-none"
                >
                  <Icon name="check" /> Accept
                </button>
                <button
                  type="button"
                  aria-label={`Reject ${whose}“${shown}”`}
                  aria-pressed={voterId ? a.votes?.[voterId] === false : undefined}
                  onClick={() => onRule(id, false)}
                  className="btn-pop focus-pop flex-1 border-ink bg-pop-red px-3 py-1.5 text-sm text-paper sm:flex-none"
                >
                  <Icon name="cross" /> Reject
                </button>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Verdict({ answer }) {
  if (!answer.text) return <Mark yes={false} label="Blank" />;
  if (answer.verdict === 'right') return <Mark yes label={answer.why === 'table' ? 'Accepted' : 'Fits'} />;
  if (answer.verdict === 'wrong') return <Mark yes={false} label={answer.why === 'table said no' ? 'Rejected' : 'Doesn’t fit'} />;
  return <Tag>Table decides</Tag>;
}

function Tag({ children }) {
  return (
    <span className="shrink-0 rounded-md border border-ink bg-surface px-1.5 py-0.5 font-display text-xs font-bold text-fg-strong">
      {children}
    </span>
  );
}
