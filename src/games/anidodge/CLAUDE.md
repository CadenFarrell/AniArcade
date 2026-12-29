# AniDodge — design notes

Caden's "Dodge the judge" (`GAME_IDEAS.md`), built 2026-12-10. One judge for the whole game;
every round a prompt ("Female main characters from Naruto", "Action anime that began in the 2010s"),
and the judge and every dodger type ONE answer in secret under a clock. Revealed together, a
dodger loses a life for:

| reason (`REASONS`) | when |
| --- | --- |
| `caught` | the answer is the judge's (`sameAnswer`, below) |
| `unfit` | it doesn't fit the prompt (the arcade's data, or the table's vote) |
| `blank` | nothing locked when the clock ran out (or the seat left) |
| `repeat` | the dodger said it in an earlier round |

Last dodger standing wins. The judge is a referee, not a contestant.

## Rules settled in the question round (Caden, 2026-12-10)

- **One judge, picked in setup or the lobby** (any seated player, or Random), 3+ players so
  "last dodger standing" means something. The pick is a `JudgeCard` select, NOT a
  "Make <name> judge" item in `PlayerSlot`'s menu as first planned: that would have meant
  changing shared `PlayerSlots`. It is not a pref (`prefs.js` says why: a table, not a taste).
- **The judge's answer is graded too.** One the arcade KNOWS is wrong, or one they gave
  before, cannot be locked (`refusal`); one the table vetoes after the reveal catches nobody
  (`judgeValid: false`), though unfit, blank and repeat still cost the dodgers.
- **The wipe rule:** if every dodger still in would go out in the same round, that round
  doesn't count — nobody loses a life (`result.wipe`), the prompt moves on.
- **No reuse,** judge included: each seat's past answers are `spent`.
- **Prompt source is a setting** (`MODES`): the game narrows a ladder (default), the judge
  picks the next rung from three (`PICKS`), or the judge writes it (every answer then goes to
  the table — the arcade has no index for free text, `of: 'any'`).

## Taking turns to judge (Caden, 2026-12-29)

A setting (`judging: 'turns'`), off by default: one judge never got to win. **Points, not lives**,
because with two players left one would be judging and only one dodging.

- `openGame` writes the whole order into `judges` (seat order from the first judge, `judgeTurns`
  each), so turns are equal. `order` is then EVERYONE, `lives` is empty, and `isTurns(game)` is the one
  test for the mode. A game without `judges` is a one-judge game.
- `aliveIds` is everyone but this round's judge, which is what lets answering, voting and closing stay
  shared. Go through it and `seatIds`, never `[judgeId, ...order]`: that seats the judge twice.
- **1 to each dodger with a good answer that isn't the judge's, 1 to the judge per catch.** No wipe rule
  and no `MAX_ROUNDS`, which would cut somebody's turn.
- **Departures:** a judge gone before the reveal has their round skipped, unscored; one gone during it
  is settled without them. `round` is the index into `judges`, so a missed turn moves nobody else's.
  Fewer than three here ends the game.
- **Everyone is recorded, by place only.** The record screen keeps one best score a game and this
  game's is lives left, so points would read as beating it.
- The index in `useDodgeRoom` is keyed on the seats, not the judge, or every round would rebuild it.

## The index, and why it is not AniName's

`answers.js` builds its own index rather than importing AniName's: no game imports another's
code, and AniDodge needs fields AniName's drops (show `format`/`source`, character `gender`).
A prompt is a **rung**: `{ of: 'shows'|'characters'|'any', parts: [{ t, k, l }] }`, each part a
test (`SHOW_TESTS`, `CHARACTER_TESTS`) answering true, false or null (unknown). A rung's
answers are the intersection; an answer is wrong if any part is provably false, pending if
any is unknown. **A character answer is wrong only on a full name**: "Sakura" could be anyone,
so a partial unknown goes to the table, never a free life lost.

**A studio, format, genre or tag "no" goes to the table too** (`SOFT_PARTS`, 2026-12-26): a
franchise is one entry with its flagship season's studio and format, so Attack on Titan was
ruled wrong for MAPPA and cost a life. Cast, gender, looks, decade and source still rule alone.

**Tags are said in words** (`tagWords.js`), and one with no phrase is never a prompt: "tagged
“Male Protagonist”" read like a database (Caden's playtest). A new tag needs a line there. A
ladder holds one trivia part (studio or source), and `KIND_WEIGHT` makes those and eye colour rarer.

`prompts.js` narrows: each step adds one part, keeps at least `needFor(alive)` known answers
(the table must have room to dodge) and at most `MAX_KEEP` of the last rung's (55 → 53 is a
wasted round), and stops at `MAX_DEPTH`, when a fresh ladder of the other kind starts.
`weightOf` prefers a cut to about a third. A switched-off show roots no prompt (`offKeys`), and
recent deals are a weight, never a filter.

**Two answers match** (`sameAnswer`) when both resolve to the same key, or when either is
unresolved and one's words are a subset of the other's ("Kakashi" catches "Kakashi Hatake").
One-letter words never count, so "Zzyzx 1" and "Zzyzx 2" ARE a repeat — the component test
hit exactly this.

## Online: secrets, then each device publishes its own

An answer is hidden from everyone until the reveal, so it goes to `secrets/{me}` (owner-read),
stamped `forGame`/`forRound`; `state/` carries only `submitted[me]`. Once every active seat is
in, or `ANSWER_GRACE_MS` after the deadline, each device publishes ITS OWN answer
(`publishAnswer`, AniFake's pattern) under `once('publish:<game>:<round>')`. `PUBLISH_GRACE_MS`
after the deadline any device force-closes: an unpublished seat is a blank. The view stays
`round` across rounds, so every `once` key names the game id and round.

**The judge's device deals** (`once('deal:…')`): the judge leaving ends the game (or, taking turns, the
round) anyway, so the dealer is never a seat whose absence the game survives. It also learns the rung first, which
the judge sees regardless.

**Departures** (`settleIfComplete`): the judge gone ends the game, the dodgers ranked by lives;
a departed dodger is out; under two active dodgers alive, the game ends.

## History and results

**The judge is left out of the recorded table**: `useRecordResult` gets the dodgers only, so
the judge has no win, no loss and no group points (no other game has a non-contestant seat;
`history.js` would otherwise write them as an unplaced loser). Standings rank by lives, then
by the round a player went out (`outOn`), as AniTune's lives mode does. The recap card is
titled "Judged by <name>", because the playtest bots check every seated name reaches the
results screen, and because who judged is part of the story.

## Words the tests and bots find

"Start my clock", "Your answer", "Lock in", "Pass", "Use “<prompt>”", "Your prompt",
"Use this prompt", "Accept <name>’s “x”" / "Reject …", "Challenge …", "Fair enough",
"Continue" (local review), "Next round", "See results", headings "<name>'s Turn",
"The Reveal", "Caught!", "Doesn’t Count", "Round Over", "Clean Escape".
