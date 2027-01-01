# AniGuess — design notes

Loaded when Claude works on files in this folder. The cross-game architecture these notes
build on (rules.js, online rooms, presence, settings, profiles, styling) is in the root
`CLAUDE.md`.

## The game

`games/aniguess/` (id `aniguess`) is the arcade's first game, and the one the shared
architecture was extracted from: `rules.js`'s `{ patch, next }` shape, `useRoomCore` and the
`assignments/` node all started here. Everyone is dealt a character they cannot see. On a
turn you ask the table one yes/no question about yourself, or spend the turn on a guess. A
right guess locks you in, placed by how few turns it took. A wrong guess, a question, or a
timer running out just passes the turn.

**Places count turns, not solve order.** `correctGuess` places a solver after everyone locked
with FEWER turns, so equal turns share a place. Points are
`pointsPerPosition`, `[3, 2, 1, 0]` (the last slot is everyone who did not place, not 4th): fixed
in `prefs.js`'s `FIXED_SETTINGS` since 2026-12-29, but still sent with a game's settings. A match is `DEFAULT_MATCH_ROUNDS` (2) rounds, because a round
runs ten to twenty minutes; 0 is endless. **A match of one round has no round screen**
(`rules.roundEndView`; Caden, 2027-01-01): it repeated the final results, which now carry the round's
list themselves (`RoundStandings`). Anything keyed on `roundEnd` must ask `roundEndView` instead.

**Final chances (`LAST_STANDING_TURNS`, `turnsLeft`).** Once one player still here is unsolved
and somebody has solved, the last player gets as many turns as the slowest solver took plus 3,
then is locked out UNSOLVED: no place, no points, character shown. It replaced the old ending,
where the last player took turn after turn alone, the longest and dullest stretch of the game.
`giveUp` is the same lock, at any point. It takes two presses on screen (`FinalChances`),
never a browser `confirm()`, which blocks every other device's updates and the playtest run.
The bots never press "Give up", so it is never the only way forward.

**The last of those turns is a guess, never a question** (Caden, 2026-12-26): a question's answer
came after the round had ended. The screens enforce it (`turnsLeft === 1`), derived while
rendering, because one player's consecutive turns do not remount the turn screen.

**"Not sure" (Caden, 2026-12-26):** nobody can answer, so the same player asks something else and
the turn is neither counted nor passed. Local typed play just resets the turn. Online every
answerer still here must press it (`rules.everyoneUnsure`, marks in `pendingAction/unsure`); the
effect in `useRoom` drops the question, so a leaver cannot hold it open. Any Yes or No still wins.

**A mis-tapped answer can be put right (Caden, 2026-12-26).** `rules.correctAnswer` sets the answer
in the asker's log and never rewinds a turn, since the next player may already be asking. Online the
last-outcome banner offers "Change to No" to everyone but the asker until the next result; local
typed play shows the same banner. Talk mode has "Undo last tap", which restores the whole turn
(`useGameFlow`'s `lastTap`), because "Got it!" and "Wrong" are tapped there too.

**A lock carries the character (`characterCard`) and the round's stats (`roundStats`).** The
solve screen shows who you were. That was the punchline the game never used to show.
Putting it in `state/` is safe because everyone except the solver already knew it. The stats
ride on the lock because `newRound` clears `questionLogs`, and a lock is the only record of a
round that reaches the final screen's awards (`matchAwards`). Locks from older builds have no
stats, and awards that need them skip those locks.

## Dealing a character

`utils/characterPool.js` is shared by local and online assignment so both deal identically:

- **`getAssignableAnimeList`**: the assignee's OWN shows. `sharedShowsOnly` narrows them to
  shows at least ONE OTHER player also has, not shows everyone has. One person who can answer
  questions about the show is all a round needs. The settings card says so.
- **`pickRandomCharacter`**: `twoStepRandom` (always on since 2026-12-29, `FIXED_SETTINGS`) picks a
  show first, from those with someone left to deal, then a character in it, so the biggest cast
  is not dealt most. A re-roll never
  hands back what is on screen. A player is not dealt anyone they already were this match
  (`earlierCharacters`), unless that leaves nothing. `dedupeByName` collapses a character
  listed under several shows, so a spin-off does not give them an extra roll.
- Identity is `characterNameKey` (the name alone), as everywhere; see
  `shared/utils/character.js` for why neither `id` nor `series::name` works.

**"Any popular show" (`pool: 'popular'`; Caden, 2026-12-10):** characters from the MAIN cast
of the stills pack's well-known shows (`shared/showGuess/popularPool.js`, the pool AniFrame,
AniTune and AniRank read), under its own popularity and year dials, so a table with no lists
plays. Main cast only, because the table has to know who someone is to answer about them.
`hooks/usePopularCast` loads a fresh sample of shows' casts per assignment
(`shared/services/popularCast.js`: one cast-pack file a show, so never all of them) as list
entries, and `pickRandomCharacter`, the re-roll and `earlierCharacters` deal from them
unchanged. **"Pick manually" lists EVERY show in the pool, best known first** (Caden,
2026-12-22; it was the ~16 sampled, which rarely held the one somebody had in mind): a show's
cast loads when it is opened, so its search is by show title only and opens nothing by itself. Online, each non-assignee device samples on its own; that is safe
because the proposal carries the character itself, so no two devices' pools need agree. Setup
and the lobby need no lists; the shared switch, the show pick, "Peek at my anime list" and
the guess box's list suggestions (which would never hold the answer) hide.

AniGuess does not use `recentDeals.js`: the table picks, or the dice roll per player.

**Grading (`utils/guessMatch.js`)** takes the whole name or nickname, any whole words of it, or
one wrong letter in a long word (`shared/utils/nameMatch.js`'s `matchesName`). It took any three
letters in a row until 2026-12-26 ("ack" was Levi). A part a castmate shares ("Ackerman") names
nobody; `castmates` reads the guesser's own list, so the popular pool has none to check.
Dealing skips narrators and characters with AniList's blank picture (`isDealable`). Typed guesses get suggestions (`shared/utils/guessSuggest.js`,
shared with AniWave and AniFake).

## Local play

`hooks/useGameFlow.js` owns all game state. `LocalGame.jsx` owns only `view`. The session
auto-saves, and "Resume Game" restores it (its own save format; the other games share `useSavedGame`). Only in-progress views are saved, never a menu or a
list editor, or Resume would land on a screen with no game behind it.

Assignment is pass-and-play: the assignee looks away while the table picks
(`CharacterAssignment`, "Pick random" / "Pick manually", re-roll, "Confirm"), then
`CharacterReveal` shows everyone else the character as a full-colour character sheet. It is
the one place in the arcade a character is NOT inked grey, because this is the moment
everybody has to memorise them. `WhoIsWhoPanel` lets the table check again later: "Forgot a
character?" locally (gated per player), "See everyone's characters" online, only on the answering
screen and only when there is somebody besides the pinned guesser (3+ players).

"Pick manually" (`AnimeBrowser`, local and online) shows each show's poster beside its title,
since the assignee is looking away. "Peek at my anime list" (`PeekPanel`) stays titles only ON
PURPOSE: a poster usually shows the main cast, so it would show a lead their own face.

**Talk mode (`talkMode`, local only):** questions are asked aloud, and the device only records
what happened. `TalkTurn` puts all four outcomes on one screen (Yes / No / Got it / Wrong),
one tap, no Back, since nothing is staged. The log has no text, so `utils/answerTrail.js`
shows the answers as a trail, oldest first. The log itself is newest first, so the trail
reverses a COPY. It is a pure module so the flip is testable. The timer works in both modes;
online, each guesser's own device runs it.

## Online

`hooks/useRoom.js` configures `useRoomCore` with `playersPath: 'gameSession/players'` (every
other game uses `players`). **The secret is your own character**, in
`assignments/{playerId}`, which everyone except the owner may read and write. The rules
pattern is explained in `.claude/rules/online-rooms.md`.

- **The guesser's device never holds its own character.** It writes only raw question or guess
  text to `pendingAction`. Another device claims it in a transaction (`resolvePendingAction`)
  and resolves it: a question is answered by a human (`OnlineAnswererView`), a guess is graded
  automatically by whichever answering device wins the claim. A give-up goes the same way, so
  the lock can carry the character the guesser cannot read.
- **Assignment is a collective pick, and nobody's pick can be overwritten** (Caden, 2026-12-26;
  one shared proposal used to be wiped by the next). Each non-assignee has ONE pick and ONE vote
  of their own in the assignee's `assignments/` slot, all shown side by side (`PickBoard`), and it
  locks when everyone here approves the same one: `shared/utils/pickBoard.js`, AniTag's too.
  Picking approves, in the same write, except for a lone picker (a table of two), where it would
  lock the first roll unseen: there the button reads "Use this character" (Caden, 2027-01-01).
- **The reveal waits for everyone who can see it** (Caden, 2026-12-26; one tap used to close it on the
  whole table). `revealWaiting` drops leavers, and the first reader still here moves the room on. A
  card that fails to load still offers Ready, or one phone would hold everybody.
- **Two question lists on the answering screen** (`QuestionLog`): the guesser's open and purple, your
  own folded and blue, each with its player's face. Entries are numbered from the first one asked.
- **Stamped, never cleared:** picks and the locked character carry the match id AND the round, so a
  stale one is unreadable rather than silently wrong. The match id because rounds restart on a rematch.
- **`lastOutcome`** is the shared "what just happened" line. A remote guesser's turn ends the
  instant they act, so without it the answer would never reach their screen.
- **Banking a round is claimed (`claimRoundBanking`, keyed by round number).** `finishRound`
  and the below-two-players `endSession` hatch can both try to fold the locks into
  `totalScores`, and `applyRoundScores` is not idempotent. A failed claim is NOT swallowed:
  "someone else is banking" and "the write failed" need different handling.
- Starting a round and ending the session are host-only. Two devices dealing at once would
  compute different starting seats from their own view of who is here.
- Departures: `skipDepartedAssignment`, `skipDepartedTurn` and the `skipIds` on every turn
  rule step over anyone who left. Their log and turn count stay in case they come back.
  `smoke/aniguess.smoke.test.js` covers it.

Sounds are per phone: each phone sounds only for its own result, so a room of phones does not
chime at once for one player's answer. Yes sounds `correct` and No `wrong`, and "your turn" waits for
the answer you just gave (`answerLeft` in `services/moments.js`): with two players answering makes it
your turn, and the bright chime on top of a No sounded like a right answer (Caden, 2027-01-01).

Words the playtest strategy (`playtest/strategies/aniguess.js`) presses: "Resume game", "Pick
random", "Pick manually", "Re-roll", "Confirm", "Approve this pick", "Use this character", "You approved", "Ask a
Question", "Submit Guess", the "Your question" / "Your guess" boxes with "Ask" / "Guess",
"Back", "Yes", "No", "Got it", "Wrong", "Pass the device", "Not sure", "Forgot a character?", "Peek at my anime
list", "Next round", "End & see leaderboard", "Final results".

## Recent deals

A random pick leans away from who the last few games revealed (`pickRandomCharacter`'s `recent`);
a character picked by hand never does. Online every phone remembers, since any of them may roll next.
