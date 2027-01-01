import { useCallback, useEffect, useState } from 'react';
import AniRankSetup from './components/AniRankSetup';
import AniRankRound from './components/AniRankRound';
import AniRankResults from './components/AniRankResults';
import AniRankFinal from './components/AniRankFinal';
import { isFinalRound, matchLabel } from '../../shared/utils/match';
import TierMode from './TierMode';
import { POPULAR_PER_SHOW, buildDeck, popularItems } from './utils/deck';
import { loadPopularList, POPULAR_LOAD_FAILED } from './services/popularDeck';
import { readRecentDeals, rememberDealt } from '../../shared/utils/recentDeals';
import { getAxis, isOpinion } from './axes';
import { applyRoundScores, roundLogEntry, subjectFor } from './rules';
import { useSavedGame } from '../../shared/hooks/useSavedGame';
import ResumePrompt from '../../shared/components/ResumePrompt';
import { HubButton } from '../../shared/ui';
import TablePortraits from '../../shared/components/TablePortraits';
import { useMatchCall } from '../../shared/components/matchCall';

// Single-device pass-and-play. A thin view-router, the same shape as
// src/games/anitune/LocalGame.jsx: it holds a `view` string and hands the work
// to dumb screens from components/.
export default function LocalGame({ onExit, onBack }) {
  const callMatch = useMatchCall();
  const [view, setView] = useState('setup'); // setup | round | results | final | tiers
  const [error, setError] = useState(null);
  const [game, setGame] = useState(null); // { players, deck, axis, subjectId, ... }
  const [finished, setFinished] = useState(null); // { boards, scores }
  // Counts rounds rather than tracking a subject directly, so "play again" walks
  // the roster instead of asking the same person to be the subject every time.
  const [roundIndex, setRoundIndex] = useState(0);
  // The running total across every round of this sitting, exactly as the online
  // hook keeps it. Local play used to hand the results screen ONE round's
  // scores as `totalScores` and then throw them away on "New ten", so
  // rules.applyRoundScores was dead code in this path and a local session had no
  // memory — the same game scored differently depending on how you were playing
  // it. AniFake's LocalGame is the shape being matched here.
  const [totalScores, setTotalScores] = useState({});
  // One line per finished round (rules.roundLogEntry), for the final awards.
  const [log, setLog] = useState([]);
  // A round read back from the save, for the round view to open on.
  const [resumed, setResumed] = useState(null);

  // The whole match is kept, on the results between two rounds as well as in one: that is
  // where a table puts the device down. The final scores clear it (toFinal).
  const { offer, take, save, clear, leave } = useSavedGame('anirank');
  const keep = useCallback((now) => {
    if (!game) return;
    const { players, ...rest } = game;
    save(players, { game: rest, roundIndex, totalScores, log, ...now });
  }, [game, roundIndex, totalScores, log, save]);
  const handleProgress = useCallback((round) => keep({ view: 'round', round }), [keep]);
  useEffect(() => {
    if (view === 'results' && finished) keep({ view: 'results', finished });
  }, [view, finished, keep]);

  const resume = () => {
    const { players, data } = take() ?? {};
    if (!data?.game || !(data.view === 'results' ? data.finished : data.round)) { clear(); return; }
    setGame({ ...data.game, players });
    setRoundIndex(data.roundIndex);
    setTotalScores(data.totalScores);
    setLog(data.log);
    setFinished(data.finished ?? null);
    setResumed(data.round ?? null);
    setView(data.view);
  };
  const toFinal = () => { clear(); setView('final'); };
  const toSetup = () => { clear(); setGame(null); setView('setup'); };

  // `axis` is a spec — a built-in's id, or the whole definition of a prompt the
  // player wrote, which no lookup could recover. getAxis resolves either.
  async function start({ players, pool = 'lists', sharedOnly, showsOff = [], axis, scoring, blind, format = 'round', rounds = 0, pace = 'card' }, nextRound = 0) {
    setError(null);
    // Round zero is the only way into a fresh sitting — the setup screen calls
    // start() with the default, "New ten" always passes roundIndex + 1 — so
    // clearing here covers every path back to setup without a second reset to
    // keep in step with this one.
    if (nextRound === 0) { setTotalScores({}); setLog([]); clear(); }
    const resolved = getAxis(axis);

    // The tier-list formats have no deck, no subject and no score — they take
    // the whole pool rather than ten cards of it, so none of the round setup
    // below applies. See TierMode.jsx.
    if (format !== 'round') {
      setGame({ players, sharedOnly, axis, format });
      setFinished(null);
      setView('tiers');
      return;
    }

    // The popular pool's cards come from this site's packs, loaded per deal: a
    // new round re-samples the characters too (services/popularDeck.js).
    let items = null;
    if (pool === 'popular') {
      const list = await loadPopularList(resolved);
      if (!list) { setError(POPULAR_LOAD_FAILED); return; }
      items = popularItems(list, resolved);
    }
    const { deck, candidates, enough } = buildDeck(players, {
      axis: resolved, sharedOnly, showsOff, items, perShow: items ? POPULAR_PER_SHOW : null, recent: readRecentDeals('anirank'),
    });
    if (!enough) {
      // The setup screen already gates on this, so reaching here means the
      // roster changed under it — say the number rather than failing silently.
      const noun = resolved.items === 'characters' ? 'characters' : 'shows';
      setError(`Only ${candidates} ${noun} to draw from, and this mode needs 10.`);
      return;
    }
    rememberDealt('anirank', deck.map((c) => c.id), { extend: nextRound > 0 });
    const subjectId = isOpinion(resolved)
      ? subjectFor(players.map((p) => p.id), nextRound)
      : null;
    // `blind` rides along in `game` so onPlayAgain, which re-passes the whole
    // object back into start(), deals the next ten the same way.
    setGame({ players, deck, pool, sharedOnly, showsOff, axis, scoring, blind, subjectId, rounds, pace });
    setRoundIndex(nextRound);
    setFinished(null);
    setResumed(null);
    setView('round');
    if (nextRound === 0) callMatch();
  }

  // Stable, so AniRankRound's finish effect isn't re-armed every render — and
  // the functional update is what makes a double-fire harmless if it ever is.
  const handleFinish = useCallback((result) => {
    setFinished(result);
    setTotalScores((totals) => applyRoundScores(totals, result.scores));
    setLog((l) => [...l, result.entry]);
    setView('results');
  }, []);

  // Every local screen sits under one fixed "Hub" button rather than carrying
  // its own way out, so the exit never moves between views. This is also what
  // separates the two exits the round has: the Hub button leaves the game, while
  // AniRankRound's own "← Leave the game" drops back to setup — they used to be the
  // same `onQuit`, so the round's Hub button went to setup and never home.
  const body = () => {
    if (view === 'tiers' && game) {
      return (
        <TierMode
          players={game.players}
          sharedOnly={game.sharedOnly}
          axis={game.axis}
          format={game.format}
          onBack={toSetup}
        />
      );
    }

    if (view === 'round' && game) {
      return (
        <AniRankRound
          players={game.players}
          deck={game.deck}
          axis={game.axis}
          subjectId={game.subjectId}
          scoring={game.scoring}
          blind={game.blind}
          pace={game.pace}
          totalScores={totalScores}
          resumed={resumed}
          onProgress={handleProgress}
          onFinish={(result) => handleFinish({
            ...result,
            entry: roundLogEntry(
              { deck: game.deck, boards: result.boards, subjectId: game.subjectId },
              game.players.map((p) => p.id),
              { opinion: isOpinion(getAxis(game.axis)), scoring: game.scoring !== false },
            ),
          })}
          onQuit={toSetup}
        />
      );
    }

    if (view === 'final' && game) {
      return (
        <AniRankFinal
          players={game.players}
          totalScores={totalScores}
          log={log}
          rounds={game.rounds}
          scoring={game.scoring !== false}
          lastRound={finished && { boards: finished.boards, deck: game.deck, axis: game.axis, subjectId: game.subjectId }}
          onPlayAgain={() => start(game, 0)}
          onBack={toSetup}
        />
      );
    }

    if (view === 'results' && game && finished) {
      // The match (shared/utils/match.js): roundIndex is 0-based.
      const last = isFinalRound(roundIndex + 1, game.rounds);
      return (
        <AniRankResults
          players={game.players}
          boards={finished.boards}
          deck={game.deck}
          axis={game.axis}
          subjectId={game.subjectId}
          scoring={game.scoring}
          totalScores={totalScores}
          // What the round just played was worth, against the running total
          // above it. Online has always shown this; without it a second round
          // just changes every number with no way to see what earned it.
          roundScores={finished.scores}
          // Re-draw from the same lists rather than reusing the deck — a second
          // round of the same ten cards is no longer blind — and pass the turn to
          // the next subject.
          onPlayAgain={last ? toFinal : () => start(game, roundIndex + 1)}
          onEndMatch={last ? null : toFinal}
          matchTag={matchLabel(roundIndex + 1, game.rounds)}
          // "New ten" re-deals with the same axis and settings, so this is the
          // only route back to the options. Safe here and nowhere earlier: the
          // round is over and the deck already shown, so there is nothing left
          // to un-reveal.
          onBack={toSetup}
          playAgainLabel={last ? 'Final scores' : 'Next round'}
        />
      );
    }

    return <AniRankSetup onStart={start} error={error} onBack={onBack} />;
  };

  // Faces shared out once for the whole table (see TablePortraits), so the turn
  // strip, the pass-the-device panel and the results all match the setup slots.
  return (
    <TablePortraits players={game?.players}>
      <>
        <HubButton onClick={onExit} confirm={leave} />
        {offer && view === 'setup' && <ResumePrompt players={offer.players} onResume={resume} onDiscard={clear} />}
        {body()}
      </>
    </TablePortraits>
  );
}
