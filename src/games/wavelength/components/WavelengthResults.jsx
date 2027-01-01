import ResultsLayout, { Awards, Splash, Standings } from '../../../shared/components/Results';
import { StartBar } from '../../../shared/components/SetupLayout';
import PlayerFace from '../../../shared/components/PlayerFace';
import { Badge, Button, Card, CardRow, useShowMore } from '../../../shared/ui';
import { sessionAwards, teamResult } from '../rules';
import { computeRankedPlayers } from '../../../shared/utils/ranking';
import { splitPodium, ptsLabel } from '../../../shared/utils/podium';
import { KANA } from '../../../shared/ui/kanaText';
import descriptor from '../index';
import { useRecordResult } from '../../../shared/hooks/useRecordResult';
import { fromRanked } from '../../../shared/utils/history';

// End of session. computeRankedPlayers handles the tie rule (two players tied
// for 2nd are both 2nd, and the next is 3rd) so this screen never does its own
// sorting — every game in the arcade ends on the same leaderboard semantics.
export default function WavelengthResults({
  players, totalScores, log = [], onPlayAgain, onBack,
  team = false, playAgainLabel = 'Play again', backLabel = 'Change settings',
}) {
  const lines = log.filter(Boolean);
  // The first three rounds show until "Show all" (shared/ui/ShowMore.jsx).
  const recap = useShowMore(lines.length, 3, { noun: 'rounds' });
  const playerOf = (id) => players.find((p) => p.id === id) ?? null;
  const ranked = computeRankedPlayers(players, totalScores);
  const { winners, rest, stamp, kana } = splitPodium(ranked);
  // The finished game, into each seated profile's history (utils/history.js).
  // A pair wins or loses together, so it is recorded with no places: neither
  // finished above the other.
  const pair = team ? teamResult(lines) : null;
  const pairIds = pair?.won ? players.map((p) => p.id) : [];
  useRecordResult(
    descriptor.id, players,
    pair ? pairIds : winners.map((p) => p.id),
    pair ? {} : fromRanked(ranked),
  );
  const top = winners[0]?.total ?? 0;

  return (
    <ResultsLayout
      ceremony={pair ? 0 : rest.length}
      game={descriptor}
      title="Final scores"
      players={players}
      splash={pair ? (
        <Splash
          celebrate={pair.won}
          players={players}
          stamp={pair.won ? 'Team win' : 'Finished'}
          kana={pair.won ? KANA.winner : KANA.results}
          score={`${pair.total} of ${pair.max}`}
        >
          {pair.max > 0 && `You needed ${pair.goal} to win.`}
        </Splash>
      ) : winners.length > 0 && (
        <Splash celebrate players={winners} stamp={stamp} kana={kana} score={ptsLabel(top)} />
      )}
      bar={(
        // onPlayAgain is null online for everyone but the host — only they can
        // move the room on, and a button that silently does nothing is worse
        // than none. The status line says who the rest are waiting on.
        <StartBar width="split" status={onPlayAgain ? `${players.length} players` : 'Waiting for the host…'} ready>
          <Button variant="neutral" size="lg" onClick={onBack}>{backLabel}</Button>
          {onPlayAgain && (
            <Button variant="primary" size="lg" onClick={onPlayAgain}>{playAgainLabel}</Button>
          )}
        </StartBar>
      )}
    >
      {!pair && <Standings build ranked={rest} />}
      <Awards awards={sessionAwards(lines, players)} />
      {/* Every round, told back: who was psychic, the spectrum, the clue, where
          the target really was and who read it best. The game is the clues,
          and a final screen of totals alone forgets every one of them. */}
      {lines.length > 0 && (
        <Card title="The rounds" padding="sm" className="mb-6">
          {lines.map((l, n) => {
            const psychic = playerOf(l.psychicId);
            const best = playerOf(l.bestId);
            return (
              <CardRow key={l.round} hidden={recap.isHidden(n)}>
                <PlayerFace player={psychic ?? { id: l.psychicId, name: '?' }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-fg-helper">
                    {psychic?.name ?? 'Psychic'}: {l.left} → {l.right}
                  </span>
                  <span className="block truncate font-display text-lg font-extrabold text-fg-strong">
                    {l.clue || '—'}
                  </span>
                  {best && (
                    <span className="block truncate text-sm text-fg-helper">
                      Closest: {best.name}, off by {l.bestDistance}
                    </span>
                  )}
                </span>
                <Badge tone="neutral">{l.target}</Badge>
              </CardRow>
            );
          })}
          {recap.toggle}
        </Card>
      )}
    </ResultsLayout>
  );
}
