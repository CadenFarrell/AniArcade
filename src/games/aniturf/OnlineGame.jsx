import { useState } from 'react';
import { useAniTurfRoom } from './hooks/useAniTurfRoom';
import HostNext from '../../shared/components/HostNext';
import RoundSplit from '../../shared/components/RoundSplit';
import RoomSetup from '../../shared/components/RoomSetup';
import descriptor from './index';
import RoomShell from '../../shared/components/RoomShell';
import ResultImpact from '../../shared/components/ResultImpact';
import RoundHeader from '../../shared/components/RoundHeader';
import { StartBar } from '../../shared/components/SetupLayout';
import WaitingScreen from '../../shared/components/WaitingScreen';
import { countCharacters } from '../../shared/utils/profileStats';
import { useSoundCue } from '../../shared/hooks/useSoundCue';
import { Backdrop, Banner, Button, HubButton, Screen } from '../../shared/ui';
import OnlineLobby from './components/OnlineLobby';
import TeamStrip from './components/TeamStrip';
import ClueTurn from './components/ClueTurn';
import GuessPanel from './components/GuessPanel';
import ClueLog from './components/ClueLog';
import TurfBoard from './components/TurfBoard';
import AniTurfResults from './components/AniTurfResults';
import { winLine } from './components/winLine';
import { TEAM_NAMES, hasSeenKey } from './rules';

// The online view-router: room.view picks lobby / play / results, and inside
// play the game's own phase picks the screen — and, for each phase, which of
// three seats this phone is in: the team on turn's clue-giver, one of its
// guessers, or watching.
export default function OnlineGame({ onBack, onExit }) {
  const room = useAniTurfRoom();
  const { game, myTeam, amGiver, key } = room;

  // The latest guess's landing. Each phone stamps ITS OWN team's results (the
  // arcade's sound rule) and hears the other team's as a plain reveal. Only
  // guesses made after this phone arrived, so a refresh does not replay the
  // last one.
  // Adjusted while rendering (the arcade's pattern for derived-from-props
  // state), and cleared between games — the lobby has no game — so the next
  // game counts from its first guess.
  const [firstSeen, setFirstSeen] = useState(null);
  if (game && firstSeen == null) setFirstSeen(game.log.length);
  if (!game && firstSeen != null) setFirstSeen(null);
  const lastEvent = game?.log.at(-1);
  const fresh = game && firstSeen != null && game.log.length > firstSeen
    && ['claim', 'other', 'miss'].includes(lastEvent?.kind);
  const eventKey = fresh ? `${game.round}:${game.log.length}` : null;
  const mine = fresh && lastEvent.team === myTeam;
  useSoundCue('reveal', fresh && !mine ? eventKey : null);
  // My go: my clue to give, or my team's board to play.
  useSoundCue('turn', game?.phase === 'clue' && amGiver && game.turn === myTeam
    ? `clue:${game.round}:${game.log.length}` : null);

  if (!room.roomCode) {
    return (
      <>
        <HubButton onClick={onExit} />
        <RoomSetup game={descriptor} room={room} onBack={onBack} tone="plum" stat={(p) => `${countCharacters(p)} characters`} />
      </>
    );
  }

  const shell = (children, opts) => <RoomShell room={room} onExit={onExit} seats={game && [...game.teams.red, ...game.teams.blue]} {...opts}>{children}</RoomShell>;

  if (!room.view) return shell(<WaitingScreen title="Loading room…" />);
  if (room.view === 'lobby') return shell(<OnlineLobby room={room} />, { codeInPage: true });

  if (room.view === 'results' && game?.winner) {
    return shell(
      <AniTurfResults
        game={game}
        players={room.seatedPlayers}
        totalScores={room.totalScores}
        departedIds={room.departedIds}
        onPlayAgain={room.returnToLobby}
        playAgainLabel="Back to lobby"
      />,
      // The final results: the host may take the table on to another game.
      { nextGame: true },
    );
  }

  if (room.view !== 'play' || !game) return shell(<WaitingScreen title="Loading…" />);

  const byId = new Map(room.players.map((p) => [p.id, p]));
  const giverOf = (team) => byId.get(game.clueGivers[team]);
  // A clue-giver sees the key on every screen of the game — it is on their own
  // phone — and nobody else ever does.
  const keyView = amGiver ? key : null;
  const impact = (
    <ResultImpact result={mine ? (lastEvent.kind === 'claim' ? 'correct' : 'wrong') : null} eventKey={mine ? eventKey : null} />
  );

  if (game.phase === 'deal') {
    return shell(
      <WaitingScreen
        title="Dealing the board…"
        subtitle={`${[giverOf('red'), giverOf('blue')].map((p) => p?.name).filter(Boolean).join(' and ')} are getting the key.`}
      />,
    );
  }

  // The latest hand-over, shown until the next clue — news for the turn it
  // happens in, not a fixture for the rest of the game.
  const lastSwap = game.log.findLastIndex((e) => e.kind === 'migrate');
  const swap = lastSwap >= 0 && !game.log.slice(lastSwap).some((e) => e.kind === 'clue') ? game.log[lastSwap] : null;
  // Somebody who gave clues, lost the job by dropping out, and came back: they
  // have read the key, so they watch (rules.hasSeenKey).
  const benched = !amGiver && hasSeenKey(game, room.myPlayerId);

  const strip = <TeamStrip game={game} players={room.seatedPlayers} youId={room.myPlayerId} departedIds={room.departedIds} />;
  const banner = (swap || benched) && (
    <Banner tone="info" className="mb-4">
      {benched
        ? 'You gave clues earlier, so you know whose is whose. You can’t guess in this game.'
        : `${byId.get(swap.from)?.name ?? 'A clue-giver'} left, so ${byId.get(swap.to)?.name ?? 'a teammate'} now gives ${TEAM_NAMES[swap.team]}’s clues.`}
    </Banner>
  );

  if (game.phase === 'over') {
    return shell(
      <>
        <Backdrop />
        <Screen width="split" className="pb-36!">
          {impact}
          <RoundSplit
            wide="right"
            left={(
              <RoundHeader
                title={`${TEAM_NAMES[game.winner]} wins`}
                tag="Game over"
                hint={winLine(game)}
              />
            )}
          >
            <TurfBoard game={game} keyView={keyView} keyTeam={myTeam} />
          </RoundSplit>
          {/* Pinned, as on one device: under the board it sat below a laptop's fold. */}
          <StartBar width="split" ready status="The next screen shows whose everybody was.">
            <HostNext readyKey={`over:${room.roundNumber}`} variant="primary" size="lg" onClick={room.finishGame}>See results</HostNext>
          </StartBar>
        </Screen>
      </>,
    );
  }

  if (game.phase === 'clue') {
    const mineToGive = amGiver && game.turn === myTeam;
    return shell(
      <>
        <Backdrop />
        <Screen width="split" className={mineToGive ? 'pb-48!' : ''}>
          {impact}
          {banner}
          {mineToGive ? (
            key ? (
              <ClueTurn game={game} team={myTeam} keyView={key} onClue={room.giveClue} />
            ) : <p role="status" className="mb-5 text-center text-lg text-fg-body">Getting the key…</p>
          ) : (
            <>
              <RoundSplit
                wide="right"
                left={(
                  <RoundHeader
                    title={`${TEAM_NAMES[game.turn]}'s Turn`}
                    tag="Clue"
                    hint={`Waiting for ${giverOf(game.turn)?.name ?? 'the clue-giver'} to give a clue.`}
                  />
                )}
              >
                <TurfBoard game={game} keyView={keyView} keyTeam={myTeam} />
              </RoundSplit>
            </>
          )}
          {strip}
          <ClueLog game={game} players={room.players} />
        </Screen>
      </>,
    );
  }

  // Guessing.
  const canAct = game.turn === myTeam && !hasSeenKey(game, room.myPlayerId);
  return shell(
    <>
      <Backdrop />
      <Screen width="split" className="pb-36!">
        {impact}
        {banner}
        <GuessPanel
          key={`guess:${game.log.filter((e) => e.kind === 'clue').length}`}
          game={game}
          giverName={giverOf(game.turn)?.name}
          canAct={canAct}
          waiting={Boolean(game.pending)}
          keyView={keyView}
          keyTeam={myTeam}
          onClaim={room.requestClaim}
          onStop={room.stop}
        >
          {strip}
          <ClueLog game={game} players={room.players} />
        </GuessPanel>
      </Screen>
    </>,
  );
}
