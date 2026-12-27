import { describe, it, expect, afterAll } from 'vitest';
import { ref, get } from 'firebase/database';
import { device, seatTable, until, sleep, GRACE_WAIT, syncErrors } from './harness';

const HOOK = ['src/games/aniact/hooks/useActRoom.js', 'useActRoom'];
// Characters only, so a guess is a name the test can spell.
const BASE = { laps: 1, actSeconds: 60, choices: 3, sounds: false, characters: true, shows: false, moves: false };

const NAMES = ['Aoi', 'Kenji', 'Rin', 'Sora', 'Taku', 'Yui', 'Haru', 'Mio', 'Ren', 'Nao', 'Kai', 'Emi'];
const pictured = (name) => ({
  id: name.toLowerCase(),
  name,
  animeList: NAMES.map((n, i) => ({
    id: `anilist_anime_${4000 + i}`,
    title: `Stage Show ${i}`,
    characters: [{ id: `anilist_char_${i}`, name: `Actor ${n}`, role: 'Main', imageUrl: `https://s4.anilist.co/c/${i}.jpg`, favourites: 10 }],
  })),
});

const all = [];
const mk = (n) => { const d = device(n, ...HOOK); all.push(d); return d; };
afterAll(() => all.forEach((d) => d.unmount()));

// Join order alternates the sides: the 1st and 3rd are Red, the 2nd and 4th Blue.
async function table(ids, names) {
  const devs = ids.map(mk);
  await seatTable(devs, names.map(pictured));
  await devs[0].act((r) => r.startGame(BASE));
  await until(() => devs.every((d) => d.r.view === 'round' && d.r.game?.dealt), { what: 'first offer dealt' });
  const by = (id) => devs.find((d) => d.r.myPlayerId === id);
  return { devs, by };
}

describe('AniAct online', () => {
  it('shows the card to the actor alone, and takes guesses from their team only', async () => {
    const { devs, by } = await table(['a', 'b', 'c', 'd'], ['Ann', 'Ben', 'Cat', 'Dan']);
    const game = () => devs[0].r.game;
    expect(game().teams.red).toHaveLength(2);
    expect(game().teams.blue).toHaveLength(2);
    const actor = by(game().actor);
    const mate = by(game().teams.red.find((id) => id !== game().actor));
    const rival = by(game().teams.blue[0]);

    expect(actor.r.choices).toHaveLength(3);
    expect(mate.r.choices).toEqual([]);
    const peek = await get(ref(rival.db, `rooms/${actor.r.roomCode}/secrets/${actor.r.myPlayerId}`)).then(() => 'READ', (e) => String(e.message));
    expect(peek).toMatch(/permission/i);

    await actor.act((r) => r.choose(r.choices[1].key));
    await until(() => actor.r.card, { what: 'picked' });
    const { name } = actor.r.card;
    await actor.act((r) => r.start());
    await until(() => devs.every((d) => d.r.game.phase === 'acting' && d.r.game.kind === 'characters'), { what: 'acting' });
    expect(JSON.stringify(mate.r.game)).not.toContain(name);

    // The other team's guess never lands, right or not.
    await rival.act((r) => r.guess(name));
    await mate.act((r) => r.guess('Nobody At All'));
    await until(() => devs.every((d) => d.r.game.guesses[0]?.verdict === 'wrong'), { what: 'wrong judged' });
    expect(game().guesses).toHaveLength(1);
    await mate.act((r) => r.guess(name.split(' ')[1]));
    await until(() => devs.every((d) => d.r.game.phase === 'revealed' && d.r.game.reveal), { what: 'revealed' });
    expect(rival.r.game.reveal.name).toBe(name);
    expect(rival.r.game.teamScores).toEqual({ red: 1, blue: 0 });
    expect(rival.r.game.got.by).toBe(mate.r.myPlayerId);

    // On to Blue: their actor's phone deals, and "They said it" scores too.
    await devs[0].act((r) => r.next());
    await until(() => devs.every((d) => d.r.game.team === 'blue' && d.r.game.dealt), { what: 'Blue dealt' });
    const second = by(game().actor);
    expect(second.r.choices.map((c) => c.name)).not.toContain(name);
    await second.act((r) => r.choose(r.choices[0].key));
    await until(() => second.r.card, { what: 'Blue picked' });
    await second.act((r) => r.start());
    await until(() => devs.every((d) => d.r.game.phase === 'acting'), { what: 'Blue acting' });
    await second.act((r) => r.got());
    await until(() => devs.every((d) => d.r.game.teamScores.blue === 1), { what: 'Blue scored' });
    expect(syncErrors(devs)).toEqual([]);
  });

  it('ends the game when a team is left too small to act and guess', async () => {
    const { devs, by } = await table(['f', 'g', 'h', 'i'], ['Fay', 'Gus', 'Hal', 'Ivy']);
    const actor = by(devs[0].r.game.actor);
    const rest = devs.filter((d) => d !== actor);
    await actor.act((r) => r.choose(r.choices[0].key));
    await until(() => actor.r.card, { what: 'picked' });
    await actor.act((r) => r.start());
    await until(() => rest.every((d) => d.r.game.phase === 'acting'), { what: 'acting' });
    await actor.crash();
    await sleep(GRACE_WAIT);
    // One Red player is left, who has nobody to act for: the game is over.
    await until(() => rest.every((d) => d.r.view === 'results' && d.r.game.phase === 'finished'), { what: 'ended', timeout: 15_000 });
    expect(rest[0].r.game.teamScores).toEqual({ red: 0, blue: 0 });
    expect(syncErrors(rest)).toEqual([]);
  });

  it('voids the turn and plays on when the team can still act and guess', async () => {
    const { devs, by } = await table(['j', 'k', 'l', 'm', 'n'], ['Jo', 'Kim', 'Lee', 'Mia', 'Ned']);
    const actor = by(devs[0].r.game.actor);
    const rest = devs.filter((d) => d !== actor);
    expect(devs[0].r.game.teams.red).toHaveLength(3);
    await actor.crash();
    await sleep(GRACE_WAIT);
    await until(() => rest.every((d) => d.r.game.phase === 'revealed' && d.r.game.void), { what: 'void', timeout: 15_000 });
    await until(() => rest.some((d) => d.r.isHost), { what: 'a new host' });
    await rest.find((d) => d.r.isHost).act((r) => r.next());
    await until(() => rest.every((d) => d.r.game.team === 'blue' && d.r.game.dealt), { what: 'Blue’s turn' });
    expect(syncErrors(rest)).toEqual([]);
  });
});
