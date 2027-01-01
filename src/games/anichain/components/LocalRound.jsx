import { useState } from 'react';
import Handoff from '../../../shared/components/Handoff';
import ResultImpact from '../../../shared/components/ResultImpact';
import RoundHeader from '../../../shared/components/RoundHeader';
import NextButton from '../../../shared/components/NextButton';
import { StartBar } from '../../../shared/components/SetupLayout';
import { TEAM_NAMES, teamOf } from '../../../shared/utils/teams';
import LocalClock from '../../../shared/components/LocalClock';
import { useSoundCue } from '../../../shared/hooks/useSoundCue';
import { Backdrop, Button, Card, Screen } from '../../../shared/ui';
import { useChainRound } from '../hooks/useChainRound';
import {
  SKIPS, currentGuessers, currentValue, nextGiver, totalTurns, turnNo, turnsPerRound, valueAt,
} from '../rules';
import AniChainResults from './AniChainResults';
import ChainLine from './ChainLine';
import { WordBar } from './EntryBar';
import RoundReveal from './RoundReveal';
import { revealTitle } from '../copy';
import SecretCard from './SecretCard';
import TableScores from './TableScores';

// One device in the middle of the table. The words are said out loud and the
// guesses shouted, so the device is a scorekeeper more than a screen: it shows
// the givers their character (behind a "show us" handoff, everyone else
// looking away), then counts words, and is told who got it.
//
// The givers can peek again mid-turn, behind the same handoff — a sentence
// ten words long is a lot to steer without a glance at the card.
//
// With the word clock on (settings.wordClock), each word has that long to be
// said and "Next word" pressed; run out and the word is lost (rules.loseWord):
// it counts toward the cap and the other giver speaks next. It is the shared
// LocalClock keyed on the word, and it is not on screen while the givers peek
// or the table settles "Who got it?" (neither is the speaker stalling), so
// the word's time starts again in full after either. Both happen in front of
// the whole table, which is what keeps that from being a way to stall.
//
// With typed words (settings.words === 'typed') the givers pass the phone
// between them and type each word into the online game's WordBar, checked
// against the card's banned list as it is typed — so there is no "Banned
// word" button to press. The screen never shows the card, only the sentence,
// so nobody else has to look away; the guesses are still shouted and tapped.
export default function LocalRound({ players, settings, teams, pack, resumed = null, onProgress = null, onPlayAgain, onBack }) {
  const round = useChainRound(players, settings, teams, pack, { resumed, onProgress });
  const { game, card } = round;
  // Which deal the givers have looked at (the handoff is passed once per
  // card), and whether they are peeking again mid-turn.
  const [seen, setSeen] = useState(null);
  const [peek, setPeek] = useState(false);
  const [picking, setPicking] = useState(false);

  // Hooks before any early return. The clock's key names the word being
  // waited on; none once the cap is reached (only "Out of words" is left).
  const n = game.chain.length;
  const clockKey = settings.wordClock > 0 && game.phase === 'chain' && n < game.cap ? `${game.deal}:${n}` : null;
  const lastLost = game.phase === 'chain' && n > 0 && game.chain[n - 1].lost;
  useSoundCue('timeup', lastLost ? `${game.deal}:${n}` : null);

  if (game.phase === 'finished') {
    return <AniChainResults game={game} players={players} onPlayAgain={onPlayAgain} onBack={onBack} />;
  }

  const nameOf = (id) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const [first, second] = game.givers;
  const givers = `${nameOf(first)} and ${nameOf(second)}`;
  const tag = `Round ${game.round + 1}/${game.rounds}`;

  // The givers' look: the handoff, then the card.
  if ((game.phase === 'deal' && card) || peek) {
    const looking = peek ? `peek:${game.deal}` : game.deal;
    if (seen !== looking) {
      return (
        <Shell>
          <Handoff
            player={players.find((p) => p.id === first)}
            kicker="Clue-givers only"
            note={`Only ${givers} look. Everyone else, look away.`}
            cta={`We're ${givers}. Show us`}
            onReady={() => setSeen(looking)}
          />
        </Shell>
      );
    }
    const early = game.phase === 'deal';
    return (
      <Shell width="split">
        <RoundHeader
          title="Your Character"
          tag={tag}
          hint={early
            ? `${givers}: one word each, ${nameOf(first)} first. Don’t plan it together.`
            : 'Quick look, then hide it again.'}
        />
        <SecretCard card={card}>
          {early && game.skips < SKIPS && (
            <Button
              variant="secondary"
              fullWidth
              className="mb-3"
              // Straight to the new card: the givers are already looking.
              onClick={() => { setSeen(game.deal + 1); round.skip(first); }}
            >
              Don&apos;t know them. Deal another.
            </Button>
          )}
          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={() => { if (early) round.begin(); setPeek(false); setSeen(null); }}
          >
            Hide it
          </Button>
        </SecretCard>
      </Shell>
    );
  }

  if (game.phase === 'over') {
    const last = game.round + 1 >= game.rounds && game.turn + 1 >= turnsPerRound(game.shape);
    const label = last ? 'See results' : game.turn + 1 < turnsPerRound(game.shape) ? 'Next turn' : 'Next round';
    const impact = game.result?.kind === 'got' ? 'correct' : game.result?.kind === 'void' ? null : 'wrong';
    return (
      <Shell impact={impact} eventKey={`${turnNo(game)}`}>
        <TableScores game={game} players={players} />
        <RoundHeader title={revealTitle(game.result)} tag={`Turn ${turnNo(game) + 1}/${totalTurns(game)}`} />
        <RoundReveal game={game} players={players} />
        <StartBar width="md" status={last ? 'That was the last turn.' : `Next up: a new pair of clue-givers.`} ready>
          <NextButton variant="primary" size="lg" onClick={() => { setPicking(false); round.next(); }}>{label}</NextButton>
        </StartBar>
      </Shell>
    );
  }

  // The chain.
  const capped = n >= game.cap;
  const typed = settings.words === 'typed';
  const speaker = nextGiver(game);
  const guessers = currentGuessers(game);
  // The guesses follow the last word SAID: a word lost to the clock adds
  // nothing to the sentence (rules.currentGuessers).
  const said = game.chain.findLast((w) => !w.lost);
  const forTeam = game.shape === 'rivals' && said ? TEAM_NAMES[teamOf(game, said.by)] : null;
  const lostLine = lastLost ? `Time ran out. ${nameOf(game.chain[n - 1].by)}’s word is lost. ` : '';
  let hint;
  if (!said) {
    hint = capped
      ? `${lostLine}No word was said in time.`
      : `${lostLine}${nameOf(speaker)}, ${typed ? 'type' : 'say'} ${n ? 'the next' : 'the first'} word. It’s worth ${valueAt(game.cap, n + 1)} if it’s guessed straight away.`;
  } else {
    // Said of the word just spoken, by name: under "<next giver>'s Word" a
    // bare "this word" read as the word still to come.
    hint = `${lostLine}${forTeam ? `${nameOf(said.by)}’s word is for ${forTeam} only. ` : ''}One guess each, out loud. A right guess is worth ${currentValue(game)} now.`;
  }
  return (
    <Shell>
      <TableScores game={game} players={players} activeId={capped ? null : speaker} />
      <RoundHeader
        title={capped ? 'Last Guesses' : `${nameOf(speaker)}'s Word`}
        tag={`Word ${Math.min(n + 1, game.cap)}/${game.cap}`}
        hint={hint}
      >
        {clockKey && !picking && (
          <LocalClock key={clockKey} ms={settings.wordClock * 1000} onExpire={round.loseWord} label="Time for the word" className="" />
        )}
      </RoundHeader>
      <ChainLine game={game} players={players} />

      {guessers.length > 0 && (
        <Card title="Who got it?" padding="md" className="mb-5">
          {picking ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {guessers.map((id) => (
                <Button key={id} variant="secondary" onClick={() => { setPicking(false); round.gotIt(id); }}>
                  {nameOf(id)} got it
                </Button>
              ))}
              <Button variant="neutral" onClick={() => setPicking(false)}>Nobody yet</Button>
            </div>
          ) : (
            <Button variant="secondary" fullWidth onClick={() => setPicking(true)}>Got it</Button>
          )}
        </Card>
      )}

      <div className="mb-5 flex flex-wrap justify-center gap-3">
        <Button variant="neutral" onClick={() => { setSeen(null); setPeek(true); }}>Givers: peek again</Button>
        {!typed && <Button variant="neutral" onClick={() => round.banned(speaker)}>Banned word</Button>}
      </div>

      {typed && !capped ? (
        <WordBar
          // One bar a word: a word the clock took clears whatever was half typed.
          key={`${game.deal}:${n}`}
          banned={card?.banned ?? []}
          note={n ? `${nameOf(speaker)}’s word: pass them the phone.` : `${nameOf(speaker)} types the first word.`}
          onAdd={(w) => { setPicking(false); round.word(w, n); }}
        />
      ) : (
        <StartBar
          width="md"
          status={capped ? `That was word ${game.cap}. Last guesses, then the turn is over.` : `${nameOf(speaker)} says word ${n + 1}, then press Next word.`}
          ready
        >
          {capped
            ? <Button variant="primary" size="lg" onClick={round.outOfWords}>Out of words</Button>
            : <Button variant="primary" size="lg" onClick={() => { setPicking(false); round.word(); }}>Next word</Button>}
        </StartBar>
      )}
    </Shell>
  );
}

// Every screen's frame. The impact sits at one place in the tree for the same
// reason as AniTurf's: a fresh ResultImpact per screen would replay the last
// result whenever the screen changed.
function Shell({ width = 'md', impact = null, eventKey = null, children }) {
  return (
    <>
      <Backdrop />
      <ResultImpact result={impact} eventKey={impact ? eventKey : null} />
      <Screen width={width} className="pb-36!">{children}</Screen>
    </>
  );
}
