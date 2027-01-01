import { useCategoriesRoom } from './hooks/useCategoriesRoom';
import { useCustomCategories } from './hooks/useCustomCategories';
import RoomSetup from '../../shared/components/RoomSetup';
import descriptor from './index';
import OnlineLobby from './components/OnlineLobby';
import PickPhase from './components/PickPhase';
import TurnScreen from './components/TurnScreen';
import TurnEnd from './components/TurnEnd';
import RoundEnd from './components/RoundEnd';
import AniTagResults from './components/AniTagResults';
import WaitingScreen from '../../shared/components/WaitingScreen';
import RoomShell from '../../shared/components/RoomShell';
import { isOneRound } from '../../shared/utils/match';
import { useSoundCue } from '../../shared/hooks/useSoundCue';
import { useHeldCue } from '../../shared/hooks/useStepCues';
import { answerLeft, answerSounds } from '../../shared/services/moments';
import { useConfirm } from '../../shared/hooks/useConfirm';
import { HubButton, Screen } from '../../shared/ui';
import { POOL_LABELS } from './prefs';
import { verdictsOf } from './rules';
import { getCategory, suggestionsFor } from './categories';

// The online view-router. Same shape as src/games/wavelength/OnlineGame.jsx: a
// shell() wraps every in-room screen with the room code, a way out and the
// sync-error banner, and room.view picks the screen.
export default function OnlineGame({ onBack, onExit }) {
  const room = useCategoriesRoom();
  // This device's own written categories, offered at the top of the picker
  // when the table picks. Read here rather than out of the room for the reason the hook
  // gives: a player's list never enters room state, so only the clause the
  // table actually picks is ever published.
  const { categories: myCustom } = useCustomCategories();

  // Sounds from the room, each on the phone it belongs to. Every settled name
  // adds one entry to some trail, so the running count names each moment:
  //  - the verdicts on a name I put forward (any yes reads as a yes — it is a
  //    lead; all no is a no), or my missed call, as they land;
  //  - the seat coming round to me, once per go.
  const playing = room.view === 'round' && room.game;
  const entries = playing ? Object.values(room.trails ?? {}).flatMap((t) => t ?? []) : [];
  const settled = entries.length;
  // A hint leaves the seat where it was, so it is not another turn coming round.
  const turns = entries.filter((e) => e.kind !== 'hint').length;
  const last = playing ? room.lastPlayed : null;
  const lastMine = last && last.playerId === room.myPlayerId;
  const lastSound = !lastMine ? null
    : last.kind === 'hint' ? 'reveal'
    : last.kind === 'declaration' ? 'wrong'
      : verdictsOf(last).some((v) => v.verdict) ? 'correct' : 'wrong';
  useSoundCue(lastSound, lastMine ? `${room.roundNumber}:${settled}` : null);
  useHeldCue(
    'turn',
    playing && room.game.phase !== 'turnEnd' && room.game.phase !== 'roundEnd' && room.iAmSeat
      ? `${room.roundNumber}:${turns}`
      : null,
    // Ruling on the player before me is what brings the seat round to me.
    answerLeft,
  );

  // The host's "End <name>'s round?", drawn in the shell. Scoped to the seat:
  // the seat moves after every name, and a question left open across that move
  // is about somebody else's go — answering it must not end theirs.
  const { ask, dialog } = useConfirm(
    `${room.view}:${room.roundNumber}:${room.game?.phase ?? ''}:${room.seat?.id ?? ''}`,
  );

  if (!room.roomCode) {
    return (
      <>
        <HubButton onClick={onExit} />
        {/* No `stat`, and unlike AniWave's this is unconditional rather than a
            judgement call about which mode the host might pick: nothing in this
            game reads an anime list, so any number about one shown here would
            read as a requirement that does not exist. */}
        <RoomSetup game={descriptor} room={room} onBack={onBack} tone="lime" />
      </>
    );
  }



  // Leaving from inside a round's own screens leaves the room too, exactly as
  // the bar's Hub does (RoomShell owns that one).
  const handleExitToHub = () => {
    room.leaveRoom();
    onExit();
  };

  // Every in-room screen goes through RoomShell: the way out, the room code and
  // Leave in the top bar, and the connection banners.
  const shell = (children, opts) => (
    <RoomShell room={room} onExit={onExit} {...opts}>{children}{dialog}</RoomShell>
  );

  if (!room.view) return shell(<WaitingScreen title="Loading room…" />);
  if (room.view === 'lobby') return shell(<OnlineLobby room={room} />, { codeInPage: true });

  if (room.view === 'round' && room.game) {
    const { game } = room;
    const noun = (POOL_LABELS[room.settings?.categoryPool] ?? POOL_LABELS.characters).noun;
    const seatName = room.seat?.name ?? 'Someone';
    const nameFor = (id) => room.players.find((p) => p.id === id)?.name ?? 'Someone';

    // THE TABLE PICKS: the round opens here, one target at a time. Everyone
    // but the target sees the shared proposal and approves it; the target's
    // own device only says that the table is choosing.
    if (game.phase === 'picking') {
      if (!room.pickTarget) return shell(<WaitingScreen title="Starting the round…" />);
      return shell(
        <Screen>
          <PickPhase
            target={room.pickTarget}
            suggestions={suggestionsFor(
              room.settings?.categoryPool,
              room.settings?.useCustom === false ? [] : myCustom,
              { opinion: room.settings?.opinionCategories === true },
            )}
            noun={noun}
            takenLabels={room.takenLabels}
            picked={room.pickedCount}
            total={room.activeIds.length}
            online
            iAmTarget={room.iAmPickTarget}
            pickBoard={room.pickBoard}
            players={room.players}
            myPlayerId={room.myPlayerId}
            needed={room.approvalsNeeded}
            onPropose={room.proposeCategory}
            onApprove={room.approvePick}
          />
        </Screen>
      );
    }

    if (game.phase === 'roundEnd') {
      // One round goes straight to the final scores (the host's banking effect).
      if (isOneRound(room.settings?.rounds)) return shell(<WaitingScreen title="Adding up the scores…" />);
      return shell(
        <RoundEnd
          explain={room.explain}
          players={room.players}
          roundNumber={room.roundNumber}
          totalRounds={room.totalRounds}
          isFinalRound={room.isFinalRound}
          // Only the host advances the room. Everyone else reads the same
          // screen with the buttons replaced by a line saying who they are
          // waiting on — rendered here rather than inside RoundEnd so that
          // screen stays the same dumb component local play uses.
          canAdvance={room.isHost}
          hostName={room.hostName}
          onNext={room.nextRound}
          onFinish={room.finish}
        />
      );
    }

    if (game.phase === 'turnEnd') {
      const seatId = game.seatId;
      const row = room.explain.find((r) => r.playerId === seatId);
      return shell(
        <Screen>
          <TurnEnd
            seatName={seatName}
            isYou={room.iAmSeat}
            order={room.order}
            trails={room.trails}
            seatId={seatId}
            myPlayerId={room.myPlayerId}
            usedFor={room.usedFor}
            // From the published value, never from this device's own read:
            // the seat's device is denied the clause, and the published copy is
            // the only source that works on every device. Null for a beat while that device publishes it.
            // Resolved through getCategory because what is stored is a SPEC: a
            // built-in's id or a written category's whole definition.
            category={row?.category ? getCategory(row.category) : null}
            result={game.results?.[seatId] ?? null}
            points={row?.turnPoints ?? 0}
            cap={room.cap}
            nameFor={nameFor}
            // The host's to press, like every reveal (HostNext draws the rest
            // of the table a Ready button instead).
            canAdvance
            readyKey={`${room.roundNumber}:${seatId}`}
            isLastSeat={room.activeIds.every((id) => id === seatId || game.results?.[id])}
            onNext={room.nextTurn}
          />
        </Screen>
      );
    }

    // Everyone but the hot seat waits on the seat's clause to load from
    // assignments/ — a random deal landing, or a picked clause being read. The
    // seat needs nothing, so they never see this.
    if (!room.dealReady) {
      return shell(<WaitingScreen title="Dealing the categories…" />);
    }

    return shell(
      <Screen width="split">
        <TurnScreen
          seatName={seatName}
          roundNumber={room.roundNumber}
          totalRounds={room.totalRounds}
          noun={noun}
          phase={game.phase}
          pending={room.pending}
          // Every trail and the whole rotation — see LocalSession for why one
          // trail stopped being enough the moment the seat started moving.
          trails={room.trails}
          order={room.order}
          lastPlayed={room.lastPlayed}
          cap={room.cap}
          left={room.left}
          usedFor={room.usedFor}
          myPlayerId={room.myPlayerId}
          // Null on the hot seat's own device — by a Firebase rule rather than
          // by this line — and the resolved clause on every other. No peek:
          // online, the device that must not show a clause does not have it, so
          // there is nothing to hide behind a control.
          category={room.seatCategory}
          canName={room.iAmSeat}
          // At most one, and only while this device actually owes an answer.
          // Locally the same prop carries the whole table — see LocalSession.
          rulers={room.iMustRule ? [{ id: room.myPlayerId, name: room.myName }] : []}
          pendingJudges={room.pendingJudges}
          nameFor={nameFor}
          onPropose={room.propose}
          onDeclare={room.declare}
          // The judge id is this device's by construction, so it is thrown
          // away here — room.rule reads myPlayerId itself.
          onRule={(_judgeId, verdict) => { answerSounds(); room.rule(verdict); }}
          onPass={room.pass}
          onAskHint={room.canAskHint ? room.askHint : null}
          onCancelHint={room.cancelHint}
          onGiveHint={(_giverId, text) => room.giveHint(text)}
          // The wedge presence cannot see: a hot seat who is connected and
          // simply not naming anything. usePresence notices a device that
          // DISCONNECTS and has nothing to say about one that is connected and
          // idle, so an untimed round would wait forever. It sits on the HOST
          // because the case it covers is the seat having stopped responding —
          // and unlike AniWave's reveal it needs no secret, so the host can hold
          // it. The seat's own "give up" is the same escape from their side.
          //
          // Passed INTO the screen rather than rendered under it, so it inherits
          // the width instead of re-declaring max-w-md, and so it reads as the
          // escape hatch it is rather than as part of the turn controls.
          onAbandon={room.isHost && !room.iAmSeat ? () => ask({
            title: `End ${seatName}'s round?`,
            message: 'It scores nothing, and everyone keeps the points they have.',
            confirmLabel: 'End their round',
            cancelLabel: 'Not yet',
            onConfirm: () => room.abandonTurn(),
          }) : null}
        />
      </Screen>
    );
  }

  if (room.view === 'results') {
    return shell(
      <AniTagResults
        players={room.players}
        totalScores={room.totalScores}
        log={room.roundLog}
        explain={isOneRound(room.settings?.rounds) ? room.explain : null}
        onPlayAgain={room.isHost ? room.returnToLobby : null}
        playAgainLabel="Back to lobby"
        onBack={handleExitToHub}
        backLabel="Leave the room"
      />,
      // The final results: the host may take the table on to another game.
      { nextGame: true },
    );
  }

  return shell(<WaitingScreen title="Loading…" />);
}
