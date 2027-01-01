import { useCallback, useEffect, useRef, useState } from 'react';
import AniFakeSetup from './components/AniFakeSetup';
import LocalRound from './components/LocalRound';
import AniFakeResults from './components/AniFakeResults';
import AniFakeFinal from './components/AniFakeFinal';
import { eligibleCharacters } from './utils/pool';
import { loadPopularPool, POPULAR_LOAD_FAILED, POPULAR_TOO_FEW } from './services/popularDeal';
import { applyRoundScores, minPool, pastSecrets, roundLogEntry, seating } from './rules';
import { isFinalRound, matchLabel } from '../../shared/utils/match';
import { useRememberDealt } from '../../shared/hooks/useRememberDealt';
import { useSavedGame } from '../../shared/hooks/useSavedGame';
import ResumePrompt from '../../shared/components/ResumePrompt';
import { HubButton } from '../../shared/ui';
import TablePortraits from '../../shared/components/TablePortraits';
import { useMatchCall } from '../../shared/components/matchCall';

// Single-device pass-and-play. A thin view-router, the same shape as
// src/games/anirank/LocalGame.jsx: it holds a `view` string and hands the work
// to dumb screens from components/.
export default function LocalGame({ onExit, onBack }) {
  const callMatch = useMatchCall();
  const [view, setView] = useState('setup'); // setup | round | results | final
  const [error, setError] = useState(null);
  const [game, setGame] = useState(null); // { players, pool, settings }
  const [finished, setFinished] = useState(null);
  const [totalScores, setTotalScores] = useState({});
  // The match (shared/utils/match.js): which round this is, and one log line
  // per finished round for the final screen's awards.
  const [matchRound, setMatchRound] = useState(0);
  const [log, setLog] = useState([]);
  // Bumped per round so LocalRound remounts and re-deals rather than reusing a
  // hook whose lazy initializer has already run.
  const [roundKey, setRoundKey] = useState(0);

  // A round read back from the save, for LocalRound to open on.
  const [resumed, setResumed] = useState(null);

  // The whole match is kept, on the results between two rounds as well as in one; the
  // final scores clear it (toFinal). A pool drawn from the players' lists is worked out
  // again rather than saved (it is most of what is on them); a popular one is a sample
  // off the network, so it is kept.
  const { offer, take, save, clear, leave } = useSavedGame('anifake');
  const keep = useCallback((now) => {
    if (!game) return;
    const { players, pool, ...rest } = game;
    save(players, {
      game: { ...rest, pool: rest.settings.pool === 'popular' ? pool : null }, totalScores, matchRound, log, ...now,
    });
  }, [game, totalScores, matchRound, log, save]);
  const handleProgress = useCallback((round) => keep({ view: 'round', round }), [keep]);
  useEffect(() => {
    if (view === 'results' && finished) keep({ view: 'results', finished });
  }, [view, finished, keep]);

  const resume = () => {
    const { players, data } = take() ?? {};
    if (!data?.game || !(data.view === 'results' ? data.finished : data.round)) { clear(); return; }
    const { sharedOnly, settings } = data.game;
    setGame({
      ...data.game, players,
      pool: data.game.pool ?? eligibleCharacters(players, { sharedOnly, showsOff: settings.showsOff }),
    });
    setTotalScores(data.totalScores);
    setMatchRound(data.matchRound);
    setLog(data.log);
    setFinished(data.finished ?? null);
    setResumed(data.round ?? null);
    setView(data.view);
  };
  const toFinal = () => { clear(); setView('final'); };
  const toSetup = () => { clear(); setGame(null); setView('setup'); };

  // True while the popular pool loads, so a second tap cannot deal twice.
  const loading = useRef(false);

  // From setup, or a rematch off the final scores: totals and log cleared.
  const startMatch = (opts, spare) => start(opts, { fresh: true, spare });

  // `spare` is the pool the last round drew from. The popular pool takes a new
  // sample each round, and a load that fails past setup, where there is no
  // error banner, draws from that one again (past secrets are dealt around).
  const start = async (opts, { fresh = false, spare = null } = {}) => {
    const {
      players, sharedOnly, mode, laps, talkMode, fame, allowRedeal, rounds, clueSeconds, showsOff = [],
      pool: source = 'lists', popularity, yearFrom, yearTo,
    } = opts;
    if (loading.current) return;
    setError(null);
    const popular = source === 'popular';
    let pool;
    if (popular) {
      loading.current = true;
      pool = await loadPopularPool(opts).finally(() => { loading.current = false; }) ?? spare;
      if (!pool) { setError(POPULAR_LOAD_FAILED); return; }
    } else {
      pool = eligibleCharacters(players, { sharedOnly, showsOff });
    }
    const needed = minPool(mode);
    if (pool.length < needed) {
      // The setup screen already gates on this, so reaching here means the
      // roster changed under it — say the number rather than failing silently.
      setError(popular ? POPULAR_TOO_FEW : `Only ${pool.length} characters to draw from, and ${mode} mode needs ${needed}.`);
      return;
    }
    // talkMode rides in settings rather than on the round: it decides which
    // screen renders, never what the rules accept, so it must not reach
    // rules.startRound. `fame` is the same kind of thing one layer down — it
    // shapes the draw, not the round — and `allowRedeal` decides whether the
    // check phase exists at all. onPlayAgain spreads settings straight back in
    // here, so a re-deal keeps all of them without any extra plumbing; anything
    // left out of this object is silently dropped on the second round.
    //
    // A new match clears the totals here, in the same render as the new round:
    // cleared before the load, the final scores would redraw as all zeros.
    if (fresh) { setTotalScores({}); setLog([]); }
    setGame({
      players,
      pool,
      sharedOnly,
      settings: {
        mode, laps, wordLimit: 1, talkMode, fame, allowRedeal, rounds: rounds ?? 0, clueSeconds: clueSeconds ?? 0, showsOff,
        pool: source, popularity, yearFrom, yearTo,
      },
    });
    setMatchRound((n) => (fresh ? 1 : n + 1));
    setFinished(null);
    setResumed(null);
    setRoundKey((k) => k + 1);
    setView('round');
    if (fresh) callMatch();
  };

  // Stable, so LocalRound's finish effect isn't re-armed every render.
  const handleFinish = useCallback((result) => {
    setFinished(result);
    setTotalScores((totals) => applyRoundScores(totals, result.scores));
    setLog((l) => [...l, roundLogEntry(result.state, { fakeId: result.fakeId, secret: result.secret })]);
    setView('results');
  }, []);

  // The secret, once the reveal has shown it: later games lean away from it.
  useRememberDealt('anifake', finished?.secret ? [finished.secret.key] : null, { extend: matchRound > 1 });

  // Every local screen sits under one fixed "Hub" button rather than carrying
  // its own way out, so the exit never moves between views. Rendering it here
  // rather than per screen is what gives the pass-and-play screens inside
  // LocalRound — SecretReveal, CardCheck, VoteScreen, StealScreen and the two
  // interstitials — a way out at all; they had none, and only ClueRound's
  // "← Leave the game" (which drops back to setup, not home) ever did.
  const body = () => {
    if (view === 'round' && game) {
      return (
        <LocalRound
          key={roundKey}
          players={game.players}
          pool={game.pool}
          settings={game.settings}
          earlier={pastSecrets(log)}
          resumed={resumed}
          onProgress={handleProgress}
          onFinish={handleFinish}
          onQuit={toSetup}
        />
      );
    }

    if (view === 'final' && game) {
      return (
        <AniFakeFinal
          players={game.players}
          totalScores={totalScores}
          log={log}
          rounds={game.settings.rounds}
          onPlayAgain={() => startMatch({ players: game.players, sharedOnly: game.sharedOnly, ...game.settings }, game.pool)}
          onBack={toSetup}
        />
      );
    }

    if (view === 'results' && game && finished) {
      const last = isFinalRound(matchRound, game.settings.rounds);
      return (
        <AniFakeResults
          // Seated, so the reveal lists players in the same order and under the
          // same seat numbers the clue log and the ballot used.
          players={seating(finished.state, game.players)}
          game={finished.state}
          fakeId={finished.fakeId}
          secret={finished.secret}
          fakeCard={finished.fakeCard}
          roundScores={finished.scores}
          totalScores={totalScores}
          // Re-deals from the same pool rather than reusing the round: roundKey
          // remounts LocalRound, whose lazy initializer picks a fresh secret.
          // The last round of a match goes on to the final scores; any other
          // re-deals the next one, totals kept.
          onPlayAgain={last ? toFinal : () => start({
            players: game.players,
            sharedOnly: game.sharedOnly,
            ...game.settings,
          }, { spare: game.pool })}
          playAgainLabel={last ? 'Final scores' : 'Next round'}
          onEndMatch={last ? null : toFinal}
          matchTag={matchLabel(matchRound, game.settings.rounds)}
          // "Next round" re-deals with the same mode and settings, so this is
          // the only route back to the options. Safe here and nowhere earlier:
          // the reveal has happened, so there is no secret left to protect.
          // Starting from setup is a new match (startMatch clears the totals).
          onBack={toSetup}
        />
      );
    }

    return <AniFakeSetup onStart={(opts) => startMatch(opts)} error={error} onBack={onBack} />;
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
