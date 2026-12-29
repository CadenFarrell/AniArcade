# AniTurf — design notes

Loaded when Claude works on files in this folder. The cross-game architecture these notes
build on (rules.js, online rooms, `secrets/`, presence, settings) is in the root `CLAUDE.md`.

## The game

`games/aniturf/` (id `aniturf`) is two teams finding their own characters on one board of 25,
drawn from the seated players' lists. The **key** says whose each one is: Red's, Blue's, a
rival or nobody's. Only the two clue-givers see it, and both see all of it, so they can steer around the
other team's. A clue is one word and a number; the team guesses up to that number **plus one**
(`EXTRA_GUESSES`), and must guess once before it may stop. Theirs: keep going. Nobody's: turn over.
The other team's: found for THEM and turn over, which can win them the game (`winBy: 'gift'`).
A team wins on finding as many characters as it has of its own (`targets`). There is no character that loses the game outright
(asked, and turned down).

It replaced a game of routes, safe squares and traps on the same board (Caden, 2026-12-27: no
traps, no crossing over, just a set number to find). `rules.normalizeGame` returns null for a room
saved by that game.

**The team that goes first finds one more** (`HEAD_START`), which is what pays back moving first.
The setting, "Characters to find" (`toFind`, 5 to 9, default 8), is the first team's number.
Simulated over 4,000 games a setting (clues for 1 to 3, guesses right 55%, 70% or 85% of the time),
the first team wins 42-45%, 44-46% and 47-49%, much the same at every setting: a slight overpayment,
left alone until Caden says otherwise.

**Rivals** (Caden, 2026-12-27; `rivals`, 0 to 3, default 2) are characters on the key that count for
whichever team finds them first, and the finder keeps guessing. They are EXTRA, taken from nobody's,
so no team ever needs one: finding one leaves a character of its own it no longer has to find. "The
other team then needs one fewer" was the first idea and does nothing, since both sides gain equally.
A found rival is an ordinary mark in the finder's colour; the log line's `rival: true` is what says
it was one (`rivalsFound`), and how many are left is shown to everybody. They do not change who wins:
5,000 simulated games a setting put the first team at 43-49% with 0, 1, 2 or 3.

**A clue is capped at what the team has left** (`clueLimit`), which the whole table can see.

**A board leans away from the last few boards' faces** (`drawBoard`'s `recent`,
`shared/utils/recentDeals.js`): a recent face ranks one owner lower, so a table playing again
gets a fresher board while the lean toward shared characters still holds. Consecutive boards
used to share about half their faces.

## Online: only a clue-giver ever holds the key

The key is in `secrets/{clueGiverId}` (owner-read), one copy in each clue-giver's node, stamped
`forRound` and `keyNo`. No guesser's device, the host's included, ever deals or holds it.

- **Dealing:** the first team's clue-giver writes the key to their OWN node (`dealingTeam`). Whoever
  holds it copies it into the other's node until that device says it has it (`state/game/hasKey`).
  The game sits in `deal` until both do.
- **The dealing effect waits for the first `secrets/` snapshot** (`secret.loaded`). It writes a key
  whenever it finds none, so acting on the empty value would deal over the real one on every refresh.
- **Every deal has its own `keyNo`** (random online), and every one-shot is keyed on it. Start takes two
  round trips, so a double tap dealt twice under one number and the room froze on "Dealing the
  board…". `startGame` also ignores a press while one is under way or the game is up.
- **Every step the room waits on goes through `untilDone`, never bare `once`.** A transaction can end
  uncommitted with no error, which `once` counts as done, and a re-armed `once` still needs something
  to run its effect again. `untilDone` retries until the write lands.
- **A guess** goes in `state/game/pending`, one at a time, and the guessing team's clue-giver's
  device resolves it. Its one-shot is keyed on `seq`, because the view stays `play` all game and
  `useRoomCore` only re-arms on a view change.
- **A clue-giver who leaves** is replaced by a teammate (`promoteGiver`), who gets the SAME key by
  the same copying. Only when neither clue-giver has it does `keyNo` move on and `dealKey` make one
  that agrees with the board; the same function is the opening deal.
- **Because the key survives, whoever has read it can never guess again** (`hasSeenKey`): a
  clue-giver who dropped out, was replaced and came back watches, and a banner tells them why. They
  are first in line if the job opens up again. A team with nobody else left to guess forfeits.
- Once the game is over either clue-giver publishes the key (`publishKey`) for the results.

## Screens

`TurfBoard` is every screen's board. `onSelect` makes open characters "Pick <name>" buttons;
`keyView` draws the key (a ring and letter in the team's ink, a rival in
amber with a burst, nobody's dimmed, a legend under the
board) and goes only to a clue-giver's own screen and the results. A guess is pick-then-Guess, so a
stray tap on a phone highlights rather than ends the turn. **The guessing screen puts the board
straight under its heading and pins Guess / End turn, with the clue, in a `StartBar`** — with the
team rows and clue bubble above the board, a phone had the board ~680px down and the main button
~1,200px down. The clue form is pinned the same way, its refusal reason the bar's status line. The
board is `max-w-md`: at `max-w-xl` it ran past an 800px laptop window. Text on a team header sits
on a solid patch of the team's ink, never straight on its texture (the stripes took it to ~3.4:1,
and axe cannot measure text over a background image). Teams have their own tokens (`team-red`,
`team-blue` — not pop-red/pop-blue, which mean wrong and asking) and each also carries a texture and
a letter, so a team is never colour alone. The split, the look and the teams card are shared with
AniChain (`shared/utils/teams.js`, `shared/components/teams/`); AniTurf's `TeamsCard` adds the
crown. The game's accent is the decorative `plum`.

Locally the impact frame sits at one fixed place in `LocalRound`'s tree across every screen: the
guess that ends a turn is followed straight away by the next handoff, and a fresh `ResultImpact` per
screen would replay the last result whenever the screen changed. Online, each phone stamps its own
team's results and hears the other team's as `reveal`.

Words the playtest strategy (`playtest/strategies/aniturf.js`) and `AniTurfGame.test.jsx` press:
"I'm <name>. Show me", the "Clue" textbox, "Give the clue", "Pick …", "Guess …", "End turn",
"See results", "Move <name> to Red/Blue", "Make <name> clue-giver".

## Resume (one device)

The key is saved with the game and comes back behind the clue-giver's pass screen. The totals across
games go with it, but each game's own result clears the save. The shared
rules: `.claude/rules/shared-screens.md`.
