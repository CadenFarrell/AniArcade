import ResultsLayout, { Awards, Splash, Standings } from '../../../shared/components/Results';
import PlayerFace from '../../../shared/components/PlayerFace';
import { StartBar } from '../../../shared/components/SetupLayout';
import Lives from '../../../shared/showGuess/Lives';
import { Button, Card, CardRow, useShowMore } from '../../../shared/ui';
import { useRecordResult } from '../../../shared/hooks/useRecordResult';
import { fromRanked } from '../../../shared/utils/history';
import { splitPodium } from '../../../shared/utils/podium';
import { promptText } from '../answers';
import { REASONS, dodgeAwards, standings } from '../rules';
import descriptor from '../index';

// Final standings — the one screen that records the game. The dodgers are the
// table: the judge refereed, so history, game night and the crew board leave
// them out (they are neither a win nor a loss), and the standings rank only
// the dodgers, by survival.
export default function DodgeResults({
  players, game, departedIds = [], onPlayAgain, onBack, againLabel = 'Play again',
}) {
  const dodgers = players.filter((p) => game.order.includes(p.id));
  const ranked = standings(dodgers, game);
  const { winners, rest, stamp, kana } = splitPodium(ranked);
  useRecordResult(descriptor.id, dodgers, winners.map((p) => p.id), fromRanked(ranked));
  const judge = players.find((p) => p.id === game.judgeId);

  return (
    <ResultsLayout
      ceremony={rest.length}
      game={descriptor}
      title="Final Scores"
      players={dodgers}
      // Local only; online "again" returns everyone to the lobby.
      onBack={onBack}
      backLabel="← Back to setup"
      splash={winners.length > 0 && (
        <Splash
          players={winners}
          // AniTune's lives mode names its last one standing the same way.
          stamp={winners.length === 1 && rest.length ? 'Survivor' : stamp}
          kana={kana}
          score={`${winners[0].lives} ${winners[0].lives === 1 ? 'life' : 'lives'} left`}
        />
      )}
      bar={(
        <StartBar
          width="md"
          status={onPlayAgain ? `${judge ? `${judge.name} judged` : 'One judge'} · ${dodgers.length} dodgers` : 'Waiting for the host…'}
          ready
        >
          {onPlayAgain && <Button variant="primary" size="lg" onClick={onPlayAgain}>{againLabel}</Button>}
        </StartBar>
      )}
    >
      <Standings
        build
        ranked={rest}
        departedIds={departedIds}
        score={(p) => (p.lives > 0 ? <Lives count={p.lives} className="text-pop-red" /> : `Out round ${(p.outOn ?? 0) + 1}`)}
      />
      <Awards awards={dodgeAwards(game.log, dodgers, game, { textOf: promptText })} />
      <Recap game={game} players={players} />
    </ResultsLayout>
  );
}

// Every round told back: the prompt, the judge's answer, and who it cost.
// Titled with the judge, because the standings leave them out (they refereed)
// and the results screen is where a seat that silently vanished would show —
// so it renders even when the judge left before a round finished.
function Recap({ game, players }) {
  const lines = game.log ?? [];
  const { isHidden, toggle } = useShowMore(lines.length, 3, { noun: 'rounds' });
  const nameOf = (id) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const judge = players.find((p) => p.id === game.judgeId) ?? { id: game.judgeId, name: nameOf(game.judgeId) };
  return (
    <Card title={`Judged by ${judge.name}`} padding="sm" className="mb-6">
      {!lines.length && <p className="px-1 py-2 text-sm text-fg-helper">No round finished.</p>}
      {lines.map((l, n) => {
        const losses = Object.entries(l.answers ?? {}).filter(([, a]) => a.lost);
        return (
          <CardRow key={l.round} hidden={isHidden(n)}>
            <PlayerFace player={judge} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-fg-helper">{l.prompt ? promptText(l.prompt) : `Round ${l.round + 1}`}</span>
              <span className="block truncate font-display text-lg font-extrabold text-fg-strong">
                {l.judge?.text ? `Judge: ${l.judge.label || l.judge.text}${l.judge.valid ? '' : ' (didn’t stand)'}` : 'Judge passed'}
              </span>
              <span className="block truncate text-sm text-fg-helper">
                {l.wipe
                  ? 'Didn’t count, because everyone would have gone out'
                  : losses.length
                    ? losses.map(([id, a]) => `${nameOf(id)} (${REASONS[a.lost].toLowerCase()})`).join(', ')
                    : 'Nobody lost a life'}
              </span>
            </span>
          </CardRow>
        );
      })}
      {toggle}
    </Card>
  );
}
