import { computeRankedPlayers } from '../../../shared/utils/ranking';
import { formatPoints } from '../../../shared/utils/deadline';
import { episodeLine } from '../labels';
import { hasLives, rankLives, frameAwards } from '../rules';
import ResultsLayout, { Awards, Splash, Standings } from '../../../shared/components/Results';
import { StartBar } from '../../../shared/components/SetupLayout';
import { splitPodium, ptsLabel } from '../../../shared/utils/podium';
import { Avatar, Badge, Button, Card, CardRow, Icon, useShowMore } from '../../../shared/ui';
import descriptor from '../index';
import { useRecordResult } from '../../../shared/hooks/useRecordResult';
import { fromRanked } from '../../../shared/utils/history';

// `departedIds` is online-only: anyone who left mid-match keeps the score they
// had, ranked alongside everyone else, but is dimmed and tagged so the standings
// don't read as though they played the whole round.
export default function AniFrameResults({
  // onBack is local-only: online "again" returns to the lobby, and there is no
  // local setup to go back to. Screen omits the row when it is undefined.
  players, scores, roundSize, mode, lives = null, eliminated = [], eliminatedAt = {},
  // The frames actually shown, for the recap below. `playedCount` matters
  // because Lives can end a round early: the frames after that were dealt but
  // never shown, and listing them would hand out a re-deal's answers.
  round = [], playedCount = null,
  // Every settled frame (rules.settle), for the awards; the answer window,
  // which places an answer on a zoom step.
  log = [], windowMs = null,
  departedIds = [], onPlayAgain, onBack,
}) {
  const played = round.slice(0, playedCount ?? round.length);
  // The recap shows its first five until "Show all", as AniTune's setlist does.
  const recap = useShowMore(played.length, 5, { noun: 'frames' });
  const lastManStanding = hasLives(mode);

  // Lives ranks by survival first and points only between players who went out
  // on the same frame (rules.rankLives, which says why seat order is not a
  // tiebreak).
  const lifeRanking = lastManStanding ? rankLives(players, scores, eliminated, eliminatedAt) : null;
  const ranked = lifeRanking ? lifeRanking.ranked : computeRankedPlayers(players, scores);

  // The total stands alone (a speed bonus has no fixed ceiling to put it
  // over), and the count is the frames SHOWN, since Lives can end early.
  const shown = played.length || roundSize;
  const suffix = shown ? `over ${shown} frame${shown === 1 ? '' : 's'}` : '';

  const podium = splitPodium(ranked);
  const { winners, rest, kana } = podium;
  // "Survivor" only when it is true: exactly one player never knocked out. A
  // round that ran out of frames with several still in, or took the last two out
  // together, ranks a winner on points like any other mode and stamps it so.
  const stamp = lifeRanking && ranked.length > 1 && lifeRanking.survivors === 1 && winners.length === 1
    ? 'Survivor' : podium.stamp;
  // The finished game, into each seated profile's history (utils/history.js).
  // In Lives the survivor is the one in first place, so the podium already says it.
  useRecordResult(descriptor.id, players, winners.map((p) => p.id), fromRanked(ranked));

  // An "Out" says on which frame: when the whole table goes out, the winners
  // wore a bare "Out" too, and only the frame says why they still won.
  const livesBadge = (p) => {
    const out = eliminated.includes(p.id);
    const at = eliminatedAt?.[p.id];
    return (
      <Badge tone={out ? 'red' : 'lime'}>
        {out
          ? <><Icon name="skull" /> Out{Number.isFinite(at) ? `, frame ${at + 1}` : ''}</>
          : <><Icon name="heart" /> {lives?.[p.id] ?? 0}</>}
      </Badge>
    );
  };

  return (
    <ResultsLayout
      ceremony={rest.length}
      game={descriptor}
      title="Final Scores"
      subtitle={suffix}
      players={players}
      onBack={onBack}
      backLabel="← Back to setup"
      splash={winners.length > 0 && (
        <Splash celebrate players={winners} stamp={stamp} kana={kana} score={ptsLabel(formatPoints(winners[0].total))}>
          {lastManStanding && <div className="mt-1">{livesBadge(winners[0])}</div>}
        </Splash>
      )}
      bar={(
        // Online, only the host has a replay (onPlayAgain is null for everyone
        // else): it sends the whole room back to the lobby, which is the host's
        // call, not whoever taps first.
        <StartBar
          width="split"
          status={onPlayAgain ? `${played.length} frame${played.length === 1 ? '' : 's'} played` : 'Waiting for the host…'}
          ready
        >
          {onPlayAgain && <Button variant="primary" size="lg" onClick={onPlayAgain}>Play again</Button>}
        </StartBar>
      )}
    >
      <Standings
        build
        ranked={rest}
        departedIds={departedIds}
        score={(p) => formatPoints(p.total)}
        extra={lastManStanding ? livesBadge : undefined}
      />

      <Awards
        awards={frameAwards(log, players, {
          mode,
          windowMs,
          titleOf: (i) => round[i]?.animeTitle ?? '',
          ownersOf: (i) => round[i]?.owners ?? [],
          eliminatedAt,
        })}
      />

      {/* The frames, in order: "which show was the third one?" in one place,
          with the episode each came from. The reveal named every one, so
          nothing here is new to the table. */}
      {played.length > 0 && (
        <Card title={`The ${played.length} frame${played.length === 1 ? '' : 's'}`} padding="sm" className="mb-6">
          {played.map((q, i) => (
            <CardRow key={`${q.id}:${i}`} className="text-left" hidden={recap.isHidden(i)}>
              <span className="w-6 flex-shrink-0 text-sm tabular-nums text-fg-subtle">{i + 1}</span>
              {/* The frame itself, whole: "the one with the bridge" is how a
                  table remembers it, and the show's cover is a picture nobody
                  saw this game. Same no-referrer load as FrameView. */}
              {q.stillUrl
                ? (
                  <img
                    src={q.stillUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    decoding="async"
                    className="aspect-video w-16 flex-shrink-0 rounded-pop border border-ink bg-ink object-cover"
                  />
                )
                : q.coverImageUrl
                  ? <Avatar src={q.coverImageUrl} alt="" size="sm" className="flex-shrink-0" />
                  : <span className="w-10 flex-shrink-0" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display font-extrabold text-fg-strong">{q.animeTitle}</span>
                <span className="block truncate text-sm text-fg-subtle">
                  {/* The year first: a long episode title truncates, and it
                      took the year with it. */}
                  {[q.year, episodeLine(q)].filter(Boolean).join(', ') || '—'}
                </span>
              </span>
            </CardRow>
          ))}
          {recap.toggle}
        </Card>
      )}
    </ResultsLayout>
  );
}
