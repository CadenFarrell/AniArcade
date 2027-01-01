import { useCallback, useState } from 'react';
import AniTuneSetup from './components/AniTuneSetup';
import AniTuneRound from './components/AniTuneRound';
import AniTuneResults from './components/AniTuneResults';
import { prepareQuestions } from './services/buildQuestions';
import { noSongsMessage } from './utils/labels';
import { resumeRound } from './rules';
import { useSavedGame } from '../../shared/hooks/useSavedGame';
import ResumePrompt from '../../shared/components/ResumePrompt';
import { HubButton } from '../../shared/ui';
import TablePortraits from '../../shared/components/TablePortraits';
import { useMatchCall } from '../../shared/components/matchCall';

/**
 * What gets saved, and what deliberately does not.
 *
 * `round` and `questions` are kept because they came off the network — the
 * dealt clips and the pool the typeahead suggests from — and re-fetching them
 * would mean sitting through "finding songs" again to get back to a game that
 * was already dealt. They are ids, titles and URLs, a few hundred KB at worst.
 */
const packSession = (game, state) => ({
  settings: {
    mode: game.mode, playbackRate: game.playbackRate,
    timed: game.timed, guessSeconds: game.guessSeconds,
    answerSeconds: game.answerSeconds, startingLives: game.startingLives,
  },
  round: game.round,
  questions: game.questions,
  state,
});

// Single-device pass-and-play. This is the original AniTuneGame body, unchanged —
// split out so AniTuneGame can offer the local/online choice the way AniGuessGame
// does. Online play lives in OnlineGame.jsx.
export default function LocalGame({ onExit, onBack }) {
  const callMatch = useMatchCall();
  const [view, setView] = useState('setup'); // setup | round | results
  const [preparing, setPreparing] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const [game, setGame] = useState(null); // { players, round, questions, ...settings }
  // { scores, lives, eliminated, playedCount } — the whole standings, not just
  // points, since Lives ranks on survival first and can end a round early.
  const [final, setFinal] = useState({ scores: {}, lives: {}, eliminated: [], playedCount: 0 });
  // A round restored from storage, handed to AniTuneRound as its opening state.
  // Null for a fresh deal, which is every other path into the round view.
  const [resumed, setResumed] = useState(null);

  const { offer, take, save, clear, leave } = useSavedGame('anitune');

  // Save after every state change.
  const handleProgress = useCallback((roundState) => {
    if (game) save(game.players, packSession(game, roundState));
  }, [game, save]);

  const handleResume = () => {
    const found = take();
    const { players, data: saved } = found ?? {};
    const round = saved?.round ?? [];
    const state = found && resumeRound(saved.state, players, round.length);
    if (!state) { clear(); return; }

    setGame({ ...saved.settings, players, round, questions: saved.questions ?? [] });
    setResumed(state);
    setFinal({
      scores: state.scores,
      lives: state.lives,
      eliminated: state.eliminated,
      eliminatedAt: state.eliminatedAt ?? {},
      // The question being resumed into has not been played yet, so the count
      // is the index rather than index + 1.
      playedCount: state.index,
    });
    setView('round');
  };

  async function start(settings) {
    // A fresh deal supersedes whatever was saved — including the one being
    // replayed from, since "play again" comes back through here.
    setResumed(null);
    clear();
    setPreparing(true);
    setError(null);
    setProgress({ phase: 'resolving', done: 0, total: settings.players.length });

    try {
      const { round, questions, suggestions, ...dealt } = await prepareQuestions(settings.players, {
        pool: settings.pool,
        sharedSongsOnly: settings.sharedSongsOnly,
        includeOpenings: settings.includeOpenings,
        includeEndings: settings.includeEndings,
        popularity: settings.popularity,
        yearFrom: settings.yearFrom,
        yearTo: settings.yearTo,
        samplePoint: settings.samplePoint,
        roundSize: settings.roundSize,
        showsOff: settings.showsOff,
        onProgress: setProgress,
      });

      if (!round.length) {
        setError(noSongsMessage(dealt));
        return;
      }

      // `questions` is what the guess box suggests from: the songs this deal
      // built, plus — in the popular pool — every show in the pack, which is
      // where the answer could have come from (prepareQuestions' `suggestions`).
      setGame({ ...settings, round, questions: [...questions, ...(suggestions ?? [])] });
      setFinal({
        scores: Object.fromEntries(settings.players.map((p) => [p.id, 0])),
        lives: {},
        eliminated: [],
        playedCount: 0,
      });
      // Before the round mounts, which waits for it (utils/matchOpening.js).
      callMatch();
      setView('round');
    } catch (err) {
      setError(err.message || 'Something went wrong preparing the game.');
    } finally {
      setPreparing(false);
      setProgress(null);
    }
  }

  // Every local screen sits under one fixed "Hub" button rather than carrying
  // its own way out, so the exit never moves between views.
  const body = () => {
    if (view === 'round' && game) {
      return (
        <AniTuneRound
          players={game.players}
          round={game.round}
          questions={game.questions}
          playbackRate={game.playbackRate}
          mode={game.mode}
          // Only the settings a rule acts on; the rest decided what was dealt
          // or what renders, and startRound has no use for them.
          settings={{
            timed: game.timed,
            guessSeconds: game.guessSeconds,
            answerSeconds: game.answerSeconds,
            startingLives: game.startingLives,
          }}
          initialState={resumed}
          localRace={game.localRace}
          localEntry={game.localEntry}
          hints={Boolean(game.hints)}
          onProgress={handleProgress}
          onFinish={(standings) => {
            // The round is over, so there is nothing to come back to. Clearing
            // here rather than on the results screen's buttons means every way
            // out of a finished round clears it, including the Hub.
            clear();
            setResumed(null);
            setFinal(standings);
            setView('results');
          }}
          onBackToSetup={() => {
            clear();
            setResumed(null);
            setGame(null);
            setView('setup');
          }}
        />
      );
    }

    if (view === 'results' && game) {
      return (
        <AniTuneResults
          players={game.players}
          scores={final.scores}
          lives={final.lives}
          eliminated={final.eliminated}
          eliminatedAt={final.eliminatedAt ?? {}}
          mode={game.mode}
          round={game.round}
          playedCount={final.playedCount}
          log={final.log ?? []}
          roundSize={game.round.length}
          // A fresh deal through prepareQuestions again. Not a re-fetch in
          // practice — both of AniTune's caches are warm from this game, so it
          // rebuilds from storage in moments — but it does run the whole
          // pipeline, which is what deals a new set rather than replaying this one.
          onPlayAgain={() => start(game)}
          // "Play again" deals again with the same options, so this is the
          // only route back to them. Safe here and nowhere earlier: the
          // round is over and every answer already shown.
          onBack={() => { setGame(null); setView('setup'); }}
        />
      );
    }

    return (
      <AniTuneSetup
        onStart={start}
        preparing={preparing}
        progress={progress}
        error={error}
        onBack={onBack}
      />
    );
  };

  // Faces shared out once for the whole table (see TablePortraits), so the turn
  // strip, the pass-the-device panel and the results all match the setup slots.
  return (
    <TablePortraits players={game?.players}>
      <>
        <HubButton onClick={onExit} confirm={leave} />

        {offer && view === 'setup' && (
          <ResumePrompt
            players={offer.players}
            detail={offer.data.round?.length
              ? `Song ${Math.min((offer.data.state?.index ?? 0) + 1, offer.data.round.length)} of ${offer.data.round.length}. Your scores are kept, and that song starts again.`
              : null}
            onResume={handleResume}
            onDiscard={clear}
          />
        )}

        {body()}
      </>
    </TablePortraits>
  );
}
