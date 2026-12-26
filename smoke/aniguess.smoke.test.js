import { describe, it, expect, afterAll } from 'vitest';
import { ref, get } from 'firebase/database';
import { device, profile, seatTable, until, sleep, GRACE_WAIT, syncErrors } from './harness';

const HOOK = ['src/games/aniguess/hooks/useRoom.js', 'useRoom'];
const SETTINGS = { sharedShowsOnly: true, twoStepRandom: false, talkMode: false, pointsPerPosition: [3, 2, 1, 0], timerEnabled: false, timerSeconds: 60 };

const all = [];
const mk = (n) => { const d = device(n, ...HOOK); all.push(d); return d; };
afterAll(() => all.forEach((d) => d.unmount()));

// OnlineGame.jsx's orchestration, replayed: propose → everyone approves →
// lockInAssignment → a non-assignee presses "start questioning".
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
      await until(() => others.every((d) => d.r.currentProposal?.character), { what: 'proposal visible to non-assignees' });
      expect(assignee.r.currentProposal, 'assignee must not see their proposal').toBeNull();
      for (const d of others) await d.act((r) => r.setMyApproval(true));
      await until(() => others.every((d) => Object.keys(d.r.currentProposal?.approvals ?? {}).length === others.length), { what: 'approvals in' });
      await others[0].act((r) => r.lockInAssignment());
      await until(() => devs.every((d) => d.r.view === 'reveal'), { what: 'reveal' });
      // The assignee's own slot is unreadable from their device.
      const own = await get(ref(assignee.db, `rooms/${devs[0].r.roomCode}/assignments/${assignee.r.myPlayerId}`)).then(() => 'READ', (e) => String(e.message));
      expect(own).toMatch(/permission/i);
      await others[0].act((r) => r.handleRevealDone());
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
    await r.handleTurnComplete({ id: `q${Date.now()}`, type: 'question', text: claimed.text, answer: 'yes' });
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

    // Down to one: the session ends on the leaderboard.
    const last = live[0];
    await live[1].crash();
    await sleep(GRACE_WAIT);
    await until(() => last.r.view === 'leaderboard', { what: 'leaderboard when one player is left', timeout: 15_000 });
    expect(syncErrors([last])).toEqual([]);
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
});
