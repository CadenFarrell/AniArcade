import { describe, it, expect, afterAll } from 'vitest';
import { ref, get } from 'firebase/database';
import { device, profile, seatTable, until, sleep, GRACE_WAIT, syncErrors } from './harness';

const HOOK = ['src/games/aniguess/hooks/useRoom.js', 'useRoom'];
const SETTINGS = { sharedShowsOnly: true, twoStepRandom: false, talkMode: false, pointsPerPosition: [3, 2, 1, 0], timerEnabled: false, timerSeconds: 60 };

const all = [];
const mk = (n) => { const d = device(n, ...HOOK); all.push(d); return d; };
afterAll(() => all.forEach((d) => d.unmount()));

// OnlineGame.jsx's orchestration, replayed: pick → everyone approves →
// lockInAssignment → every non-assignee presses Ready.
async function assignEveryone(devs, P) {
  for (let guard = 0; guard < 12; guard++) {
    await until(() => devs.every((d) => ['assignment', 'reveal', 'game'].includes(d.r.view)), { what: 'assignment/reveal/game' });
    const v = devs[0].r.view;
    if (v === 'game') return;
    const assignee = devs.find((d) => d.r.isMyAssignmentTurn);
    const others = devs.filter((d) => d !== assignee);
    if (v === 'assignment') {
      const idx = devs[0].r.assignmentIndex;
      const char = P[0].animeList[idx].characters[0];
      await others[0].act((r) => r.proposeCharacter(char));
      await until(() => others.every((d) => d.r.pickBoard.length === 1), { what: 'pick visible to non-assignees' });
      expect(assignee.r.pickBoard, 'assignee must not see the picks').toEqual([]);
      const { id, approvedBy } = others[0].r.pickBoard[0];
      // Picking approves, but never for a lone picker: it would lock unseen.
      expect(approvedBy).toEqual(others.length > 1 ? [others[0].r.myPlayerId] : []);
      for (const d of others) await d.act((r) => r.approvePick(id));
      await until(() => others.every((d) => d.r.pickBoard[0]?.approvedBy.length === others.length), { what: 'approvals in' });
      await others[0].act((r) => r.lockInAssignment());
      await until(() => devs.every((d) => d.r.view === 'reveal'), { what: 'reveal' });
      // The assignee's own slot is unreadable from their device.
      const own = await get(ref(assignee.db, `rooms/${devs[0].r.roomCode}/assignments/${assignee.r.myPlayerId}`)).then(() => 'READ', (e) => String(e.message));
      expect(own).toMatch(/permission/i);
      // The card stays up until everybody reading it is ready.
      for (const d of others) {
        expect(devs[0].r.view).toBe('reveal');
        await d.act((r) => r.markRevealReady());
      }
      await until(() => devs.every((d) => d.r.view !== 'reveal'), { what: 'past reveal' });
    }
  }
}

async function askOne(devs) {
  const g = devs.find((d) => d.r.isMyTurn);
  const before = devs[0].r.currentPlayerIndex;
  await g.act((r) => r.submitPendingAction('question', 'Is it a lead?'));
  const answerer = devs.find((d) => d !== g);
  await until(() => answerer.r.pendingAction?.text, { what: 'pending visible' });
  await answerer.act(async (r) => {
    const claimed = await r.resolvePendingAction();
    expect(claimed).toBeTruthy();
    await r.clearPendingAction();
    await r.handleTurnComplete({ id: `q${Date.now()}`, type: 'question', text: claimed.text, answer: 'Yes' });
  });
  await until(() => devs.every((d) => d.r.currentPlayerIndex !== before), { what: 'turn moved on' });
}

describe('AniGuess online', () => {
  it("shows a guest's lobby the settings the host picked", async () => {
    const devs = [mk('p1'), mk('p2')];
    const [A, B] = devs;
    await seatTable(devs, [profile('Pam'), profile('Quin')]);
    // What useLobbySettings does from the host's lobby, which this suite never mounts.
    await A.act((r) => r.lobbySettings.share('{"rounds":3}'));
    await until(() => B.r.lobbySettings.value === '{"rounds":3}', { what: "the host's settings" });
    await A.act((r) => r.lobbySettings.share('{"rounds":1}'));
    await until(() => B.r.lobbySettings.value === '{"rounds":1}', { what: 'the change' });
    expect(syncErrors(devs)).toEqual([]);
  });

  it('assigns secretly, takes turns, skips a departed guesser, and ends the session at one player', async () => {
    const devs = [mk('h'), mk('b'), mk('c')];
    const P = [profile('Ann'), profile('Ben'), profile('Cat')];
    await seatTable(devs, P);
    const [A] = devs;
    await A.act((r) => r.handleStartGame({ players: r.activePlayers, settings: SETTINGS }));
    await assignEveryone(devs, P);
    await until(() => devs.every((d) => d.r.view === 'game'), { what: 'game view' });

    await askOne(devs);

    // Nobody knows the answer: one "Not sure" is not enough, all of them are,
    // and the asker keeps an uncounted turn.
    const asker = devs.find((d) => d.r.isMyTurn);
    const askerId = asker.r.myPlayerId;
    const table = devs.filter((d) => d !== asker);
    const turnsBefore = A.r.turnCounts[askerId] ?? 0;
    await asker.act((r) => r.submitPendingAction('question', 'Am I tall?'));
    await until(() => table.every((d) => d.r.pendingAction?.id), { what: 'question visible' });
    await table[0].act((r) => r.markUnsure(r.pendingAction.id));
    await until(() => devs.every((d) => d.r.pendingAction?.unsure?.[table[0].r.myPlayerId]), { what: 'first not sure' });
    expect(A.r.pendingAction.resolved).toBe(false);
    await table[1].act((r) => r.markUnsure(r.pendingAction.id));
    await until(() => devs.every((d) => d.r.lastOutcome?.kind === 'unsure' && !d.r.pendingAction), { what: 'question dropped' });
    expect(A.r.currentGuesser.id).toBe(askerId);
    expect(A.r.turnCounts[askerId] ?? 0).toBe(turnsBefore);

    // Whoever is up next closes their tab: the turn must pass without them.
    const g = devs.find((d) => d.r.isMyTurn);
    const gid = g.r.myPlayerId;
    const live = devs.filter((d) => d !== g);
    await g.crash();
    await sleep(GRACE_WAIT);
    await until(() => live.every((d) => d.r.currentGuesser && d.r.currentGuesser.id !== gid), { what: 'departed guesser skipped', timeout: 15_000 });
    // The leaver can't hold up "Not sure" either.
    const asker2 = live.find((d) => d.r.isMyTurn);
    const other2 = live.find((d) => d !== asker2);
    await asker2.act((r) => r.submitPendingAction('question', 'Am I old?'));
    await until(() => other2.r.pendingAction?.id, { what: 'second question visible' });
    await other2.act((r) => r.markUnsure(r.pendingAction.id));
    await until(() => live.every((d) => d.r.lastOutcome?.text === 'Am I old?' && !d.r.pendingAction), { what: 'dropped without the leaver' });
    await askOne(live);

    // Down to one: the game waits, and the last player may end it.
    const last = live[0];
    await live[1].crash();
    await sleep(GRACE_WAIT);
    await until(() => last.r.alone && last.r.isHost, { what: 'the last player is alone', timeout: 15_000 });
    expect(last.r.view).toBe('game');
    await last.act((r) => r.seeScores());
    await until(() => last.r.view === 'leaderboard', { what: 'leaderboard when they ask' });
    expect(syncErrors([last])).toEqual([]);
  });

  it('keeps picks made at once, locks the one all approve, and corrects an answer everywhere', async () => {
    const devs = [mk('k'), mk('l'), mk('m')];
    const P = [profile('Kim'), profile('Lou'), profile('Mo')];
    await seatTable(devs, P);
    const [A] = devs;
    await A.act((r) => r.handleStartGame({ players: r.activePlayers, settings: SETTINGS }));
    await until(() => devs.every((d) => d.r.view === 'assignment'), { what: 'assignment' });
    const assignee = devs.find((d) => d.r.isMyAssignmentTurn);
    const [x, y] = devs.filter((d) => d !== assignee);
    const [one, two] = P[0].animeList.flatMap((a) => a.characters);

    // Two people picking at the same moment used to wipe each other's pick.
    // Both inside ONE act: two overlapping ones hold every React update in the process.
    await x.act((r) => Promise.all([r.proposeCharacter(one), y.r.proposeCharacter(two)]));
    await until(() => [x, y].every((d) => d.r.pickBoard.length === 2), { what: 'both picks up' });
    const pickOf = (d) => x.r.pickBoard.find((p) => p.by === d.r.myPlayerId);
    // Putting a pick up approves it, so two at once is already a split vote.
    await until(() => x.r.pickBoard.every((p) => p.approvedBy.join() === p.by), { what: 'a split vote' });
    let locked;
    await x.act(async (r) => { locked = await r.lockInAssignment(); });
    expect(locked).toBe(false);
    expect(A.r.view).toBe('assignment');
    // Changing my own pick drops the others' votes for it, moves mine to the new
    // one, and leaves everybody else's pick alone.
    await y.act((r) => r.approvePick(pickOf(x).id));
    await until(() => pickOf(x).approvedBy.length === 2, { what: 'both on mine' });
    await x.act((r) => r.proposeCharacter(one));
    await until(() => pickOf(x).approvedBy.join() === x.r.myPlayerId && pickOf(y).approvedBy.length === 0, { what: 'only my vote on the new pick' });
    await y.act((r) => r.approvePick(pickOf(y).id));
    await x.act((r) => r.approvePick(pickOf(y).id));
    await until(() => x.r.pickBoard.some((p) => p.approvedBy.length === 2), { what: 'agreed' });
    await x.act((r) => Promise.all([r.lockInAssignment(), y.r.lockInAssignment()]));
    await until(() => devs.every((d) => d.r.view === 'reveal'), { what: 'reveal' });
    expect((await x.r.readAssignment(assignee.r.myPlayerId)).name).toBe(two.name);
    for (const d of [x, y]) await d.act((r) => r.markRevealReady());
    await until(() => devs.every((d) => d.r.view !== 'reveal'), { what: 'past reveal' });
    await assignEveryone(devs, P);

    // A mis-tapped answer, put right after the turn has moved on.
    const asker = devs.find((d) => d.r.isMyTurn);
    const askerId = asker.r.myPlayerId;
    await askOne(devs);
    await until(() => devs.every((d) => d.r.lastOutcome?.entryId), { what: 'answer everywhere' });
    const next = A.r.currentGuesser.id;
    await devs.find((d) => d !== asker).act((r) => r.fixAnswer('No'));
    await until(() => devs.every((d) => d.r.lastOutcome?.corrected && d.r.questionLogs[askerId]?.[0]?.answer === 'No'), { what: 'corrected everywhere' });
    expect(A.r.currentGuesser.id).toBe(next);
    expect(A.r.turnCounts[askerId]).toBe(1);

    // A rematch counts from round 1 again: last match's picks must not come back.
    await A.act((r) => r.returnToLobby());
    await until(() => devs.every((d) => d.r.view === 'setup'), { what: 'lobby' });
    await A.act((r) => r.handleStartGame({ players: r.activePlayers, settings: SETTINGS }));
    await until(() => devs.every((d) => d.r.view === 'assignment'), { what: 'the rematch' });
    await sleep(500);
    expect(devs.every((d) => d.r.pickBoard.length === 0)).toBe(true);
    expect(syncErrors(devs)).toEqual([]);
  });

  it('a solve and a give-up carry the character, and the round is kept for the awards', async () => {
    const devs = [mk('h2'), mk('b2')];
    const P = [profile('Dee'), profile('Eli')];
    await seatTable(devs, P);
    const [A] = devs;
    await A.act((r) => r.handleStartGame({ players: r.activePlayers, settings: { ...SETTINGS, rounds: 2 } }));
    await assignEveryone(devs, P);
    await until(() => devs.every((d) => d.r.view === 'game'), { what: 'game view' });

    // The guesser names it: the answering device reads the character and the
    // lock carries it, so the guesser's own screen can show who they were.
    const g = devs.find((d) => d.r.isMyTurn);
    const other = devs.find((d) => d !== g);
    const character = await other.r.readAssignment(g.r.myPlayerId);
    await other.act((r) => r.handleCorrectGuess({ id: 'g1', type: 'guess', text: character.name, correct: true }, character));
    await until(() => devs.every((d) => d.r.view === 'correctGuess'), { what: 'solve screen' });
    expect(g.r.lastLocked.character.name).toBe(character.name);
    await other.act((r) => r.setView('game'));

    // The other player is now the last one guessing: final chances apply.
    await until(() => devs.every((d) => d.r.view === 'game' && d.r.turnsLeft != null), { what: 'final chances' });
    // They give up — resolved by the device that can read their character.
    const theirs = await g.r.readAssignment(other.r.myPlayerId);
    await g.act((r) => r.handleGiveUp(theirs));
    await until(() => devs.every((d) => d.r.view === 'correctGuess' && d.r.lastLocked?.unsolved), { what: 'out screen' });
    expect(other.r.lastLocked.character.name).toBe(theirs.name);

    await A.act((r) => r.finishRound(r.lockedPositions));
    await until(() => devs.every((d) => d.r.view === 'roundEnd' && d.r.roundHistory.length === 1), { what: 'round banked with its story' });
    expect(A.r.roundHistory[0]).toHaveLength(2);
    expect(A.r.gameSession.settings.rounds).toBe(2);

    // Play Again: the host takes the seated table back to the lobby — the room
    // reopens, nobody leaves, and a guest cannot do it for them.
    await A.act((r) => r.handleEndSession(() => {}));
    await until(() => devs.every((d) => d.r.view === 'leaderboard'), { what: 'leaderboard' });
    await other.act((r) => (r.isHost ? null : r.returnToLobby()));
    await sleep(500);
    expect(A.r.view).toBe('leaderboard');
    const host = devs.find((d) => d.r.isHost);
    await host.act((r) => r.returnToLobby());
    await until(() => devs.every((d) => d.r.view === 'setup' && d.r.roomCode), { what: 'back in the lobby' });
    expect(A.r.gameSession.players).toHaveLength(2);
    expect((await get(ref(A.db, `rooms/${A.r.roomCode}/open`))).val()).toBe(true);
    expect(syncErrors(devs)).toEqual([]);
  });

  it('a one-round match goes from its last lock straight to the final results', async () => {
    const devs = [mk('o1'), mk('o2')];
    const P = [profile('Uma'), profile('Vic')];
    await seatTable(devs, P);
    const [A, B] = devs;
    await A.act((r) => r.handleStartGame({ players: r.activePlayers, settings: { ...SETTINGS, rounds: 1 } }));
    await assignEveryone(devs, P);
    await until(() => devs.every((d) => d.r.view === 'game'), { what: 'game view' });
    const g = devs.find((d) => d.r.isMyTurn);
    const other = devs.find((d) => d !== g);
    const character = await other.r.readAssignment(g.r.myPlayerId);
    await other.act((r) => r.handleCorrectGuess({ id: 'g1', type: 'guess', text: character.name, correct: true }, character));
    await until(() => devs.every((d) => d.r.view === 'correctGuess'), { what: 'solve screen' });
    await other.act((r) => r.setView('game'));
    await until(() => devs.every((d) => d.r.view === 'game' && d.r.turnsLeft != null), { what: 'final chances' });
    const theirs = await g.r.readAssignment(other.r.myPlayerId);
    await g.act((r) => r.handleGiveUp(theirs));
    await until(() => devs.every((d) => d.r.view === 'correctGuess' && d.r.lastLocked?.unsolved), { what: 'out screen' });

    // Both press Continue at once: one banking, and nobody sees the results without it.
    const early = [];
    const watch = setInterval(() => devs.forEach((d) => {
      if (d.r.view === 'roundEnd' || (d.r.view === 'leaderboard' && !d.r.roundHistory.length)) early.push(d.r.view);
    }), 5);
    // One act round the two: overlapping acts can leave React holding every later render, and the next
    // test's devices then never mount.
    await A.act(() => Promise.all([A, B].map((d) => d.r.finishRound(d.r.lockedPositions))));
    await until(() => devs.every((d) => d.r.view === 'leaderboard'), { what: 'final results' });
    clearInterval(watch);
    expect(early).toEqual([]);
    for (const d of devs) {
      expect(d.r.totalScores[g.r.myPlayerId]).toBe(3);
      expect(d.r.roundHistory[0]).toHaveLength(2);
    }
    expect(syncErrors(devs)).toEqual([]);
  });

  it('gives back the seat of somebody Start dealt without', async () => {
    const devs = [mk('g1'), mk('g2'), mk('g3')];
    const [A, , C] = devs;
    const P = [profile('Rae'), profile('Sid'), profile('Tam')];
    await seatTable(devs, P);
    // Tam's join landed between the host's screen and the host's write.
    await A.act((r) => r.handleStartGame({ players: r.gameSession.players.slice(0, 2), settings: SETTINGS }));
    await until(() => devs.every((d) => d.r.view === 'assignment' && d.r.gameSession.players.length === 2), { what: 'dealt without Tam' });
    await A.act((r) => r.returnToLobby());
    await until(() => C.r.view === 'setup', { what: 'lobby' });
    // An ordinary republish never adds anyone; the lobby's own call does, once.
    await C.act((r) => r.updateMyProfile(P[2]));
    expect(C.r.gameSession.players).toHaveLength(2);
    for (let i = 0; i < 2; i++) await C.act((r) => r.updateMyProfile(P[2], { seat: true }));
    await until(() => devs.every((d) => d.r.gameSession.players.length === 3), { what: 'Tam back on the list' });
    expect(A.r.gameSession.players.map((p) => p.id)).toEqual(['rae', 'sid', 'tam']);
    expect(syncErrors(devs)).toEqual([]);
  });
});
