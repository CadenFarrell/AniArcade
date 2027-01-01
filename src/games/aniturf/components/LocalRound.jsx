import { useState } from 'react';
import Handoff from '../../../shared/components/Handoff';
import RoundSplit from '../../../shared/components/RoundSplit';
import NextButton from '../../../shared/components/NextButton';
import { StartBar } from '../../../shared/components/SetupLayout';
import ResultImpact from '../../../shared/components/ResultImpact';
import RoundHeader from '../../../shared/components/RoundHeader';
import { Backdrop, Screen } from '../../../shared/ui';
import { useAniTurfRound } from '../hooks/useAniTurfRound';
import { publishKey } from '../rules';
import ClueLog from './ClueLog';
import ClueTurn from './ClueTurn';
import GuessPanel from './GuessPanel';
import TeamStrip from './TeamStrip';
import TurfBoard from './TurfBoard';
import { winLine } from './winLine';
import { TEAM_STYLE } from '../../../shared/components/teams/teamStyle';

// One game on one device. The only secret is the key, and only the clue-givers
// may see it: a Handoff names the one whose clue it is, the key appears only
// after they say "show me", and it leaves the screen the moment they give the
// clue. Guessing needs no handoff — everybody may see the board.
//
// `revealed` names the handoff that has been answered ("clue:3"), so the next
// one always starts closed: a key left open on one turn can never carry over
// into the next.
export default function LocalRound({ setup, players, resumed = null, onProgress = null, onFinish }) {
  const round = useAniTurfRound(setup, { resumed, onProgress });
  const { game, key: secret, last } = round;
  const [revealed, setRevealed] = useState(null);
  const byId = new Map(players.map((p) => [p.id, p]));
  const giverOf = (team) => byId.get(game.clueGivers[team]);

  const handoff = (step, team, note) => (
    <Screen center>
      <Handoff
        key={step}
        player={giverOf(team)}
        note={note}
        cta={`I'm ${giverOf(team)?.name ?? 'the clue-giver'}. Show me`}
        onReady={() => setRevealed(step)}
      />
    </Screen>
  );

  const body = () => {
    if (game.phase === 'clue') {
      const team = game.turn;
      const step = `clue:${game.log.length}`;
      if (revealed !== step) {
        return handoff(step, team, 'Only the two clue-givers can look. Everyone else, turn away.');
      }
      return (
        <Screen width="split" className="pb-48!">
          <ClueTurn
            key={step}
            game={game}
            team={team}
            keyView={secret}
            onClue={(word, number) => { round.giveClue(word, number); setRevealed(null); }}
          />
        </Screen>
      );
    }

    if (game.phase === 'over') {
      const s = TEAM_STYLE[game.winner];
      return (
        // "See results" is pinned: under the board it started at 852px of an
        // 800px laptop window (playtest 2026-12-10), the guessing screen's story.
        <Screen width="split" className="pb-36!">
          <RoundSplit
            wide="right"
            left={(
              <RoundHeader
                title={`${s.name} wins`}
                tag="Game over"
                hint={winLine(game)}
              />
            )}
          >
            <TurfBoard game={game} />
          </RoundSplit>
          {/* The key goes to the results with the game: it is a secret no more,
              and whose everybody was is the recap. */}
          <StartBar width="split" ready status="The next screen shows whose everybody was.">
            <NextButton variant="primary" size="lg" onClick={() => onFinish({ ...game, ...publishKey(game, secret).patch })}>
              See results
            </NextButton>
          </StartBar>
        </Screen>
      );
    }

    return (
      <Screen width="split" className="pb-36!">
        <GuessPanel
          key={`guess:${game.log.filter((e) => e.kind === 'clue').length}`}
          game={game}
          giverName={giverOf(game.turn)?.name}
          canAct
          onClaim={round.claim}
          onStop={round.stop}
        >
          <TeamStrip game={game} players={players} />
          <ClueLog game={game} players={players} />
        </GuessPanel>
      </Screen>
    );
  };

  // The impact frame sits at one fixed place in the tree on EVERY screen, so it
  // is one instance for the whole game: the guess that ends a turn is followed
  // straight away by the next handoff, and its ✗ must still land there — but a
  // fresh instance per screen would replay the last result each time a screen
  // changed.
  return (
    <>
      <Backdrop />
      {last && <ResultImpact result={last.outcome === 'claim' ? 'correct' : 'wrong'} eventKey={last.key} />}
      {body()}
    </>
  );
}
