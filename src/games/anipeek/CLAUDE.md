# AniPeek — design notes

Loaded when Claude works on files in this folder. The cross-game architecture these notes
build on (rules.js, online rooms, presence, settings, profiles, styling) is in the root
`CLAUDE.md`.

## The game

`games/anipeek/` (id `anipeek`) hides a character's portrait under a 5×7 grid of tiles (`COLS`×`ROWS`, 35),
`FREE_TILES` (3) of them already off, drawn at random per card by the deal. The
opener (rotating each round) must bid how few MORE tiles they need to name the character; round the
table, everyone else bids LOWER or passes, and a pass sits out the round's bidding. The lowest
bidder then spends the bid: a tile costs 1, a hint card (studio, first aired, format, source)
costs `HINT_COST` (4), and they may name the character at any point. Right scores `32 − bid`
(`BUYABLE`, the covered tiles). Wrong opens the **steal**: one other player gets one guess at the same
picture for `STEAL_POINTS` (7), and in multiple choice the miss
costs the bidder `MISS_COST` (11, scores may go negative). It is an original design,
settled in a question round — keep the bid-down-then-prove loop as its core.

**The free tiles and the steal are Caden's calls (2026-12-27).** Merging the game into AniName or
AniFrame, or dropping it, was weighed and turned down. Two things were wrong: every round was bid on a
fully covered board, so a bid was a guess about nothing, and a miss paid every other player 7 for
sitting still, so nobody but the bidder had a reason to look. The free tiles are anywhere on the
board on purpose, so some portraits open on a face and some on wallpaper.

**Who steals (`stealerFor`):** the last player other than the bidder to bid or pass (`rival`, kept by
`placeBid` and `pass`), or the next seat here when nobody did or they have left. The bidder's wrong
name comes off the stealer's options. A wrong steal costs nothing. One stealer and not a secret guess
from everyone, because on one device that is a hand-off per player.

**The score is `BUYABLE − bid`, never "tiles still covered".** With hints in the game the two
disagree, and the bid is the number the bidder chose in front of the table. Stopping early
never changes the score, which keeps the bid the one decision that prices a round. The miss
cost exists so the lowest bid is never free.

**Multiple choice charges the bidder for a miss (`MISS_COST`, 2026-11-04).** Without it a blind
guess among four names (right a quarter of the time) makes "1" the opener's best move every round,
since a bid of 1 closes the bidding, and the round is a coin toss. It is the break-even of that
blind bid rounded up, so it averages −0.5 (`rules.test.js` pins it), while recognising a face from
one tile still pays. It was 7 while a miss also paid every opponent; without those points 7 would have
let the blind bid win. A typed miss costs only the steal: a blind typed guess is almost never right. No floor at
zero, or the cost would be free at the start of every game.

**The board was 4×4 and became 5×7** (16 tiles gave away a sixteenth of the face per tile and
left bids only 1–15). `HINT_COST` and `STEAL_POINTS` (then a miss's bonus) were tuned at 2 and 3 on the 16-tile
board and are derived from `TILES` (×TILES/16) so a hint and a steal keep their weight on any
board; the opener's default bid (`OPENING_BID`) and the reveal cascade's per-tile delay follow
`TILES` too. Retune the board in `COLS`/`ROWS` alone — but the playtest strategy copies
`MAX_BID` as a literal (Node cannot load `rules.js` there).

**Nothing in this game is private**, which is why local play has no handoff (the device goes
to whoever the heading names) and online play has no `secrets/` node. Bids are spoken, the
tiles come off in front of everyone, and a bought hint is face up for the whole table. On the
reveal every hint goes face up (`HintCards`' `showAll`), bought or not, as the recap.

## The pool and the deal

`utils/pool.js`'s `portraitPool` is `shared/utils/characterPool.js`'s `characterOwners`,
filtered three ways:

- **A real portrait**: AniList's no-picture stand-in is a real image at `…/default.jpg`, so a
  non-empty `imageUrl` is not enough.
- **Never a face someone is wearing**: every seat's portrait (`portraitsFor`) sits whole in
  the score row above the board all round, so dealt under the tiles it would be the answer on
  screen. Filtered in the pool rather than the deal, so the setup count is the number the deal
  draws from.
- **`sharedOnly`**: only characters on every list. It is off by default, since a shared pool
  rarely reaches eight portraits. The deal leans toward characters more players know either
  way: banded by owner count, then a window twice the size needed, shuffled. Faces this
  device dealt in its last few games are left out first when enough others remain
  (`dealGame`'s `recent`, `shared/utils/recentDeals.js`).

`deal.js` decides everything once, on the dealing device: `rounds + SPARES` cards, each with its
options and hints, so guests never need the pack. **Wrong options come from the same show
first, then the same gender, then anyone** (AniFake's `pickDecoy` idea), so the options cannot
be ruled out at a glance. **With hints on, only one of them may share the show:** the hints
describe the show, so four names from one show all fit every card, and a hint bought for 4 tiles
told the bidder nothing. **Hints come from the player's own import first, then the fact pack**
(`resolveShowKey`): older imports carry none of `studio`/`format`/`source`/`seasonYear`, and the
playtest fixtures carry only the year. A fact neither has is still a card, disabled, saying "No
studio on record". Labels come from `shared/utils/mediaLabels.js`, which AniQuiz shares.

Grading is `names(card, text)`: the folded name, or the same words in any order, because
romanized names arrive family-name-first from some lists and given-name-first from others.

## The board

`PeekBoard` draws the portrait in full colour (colour is half of recognising someone from one
square of hair) in AniList's own 2:3 frame, so nothing is cropped where it could never be
uncovered. **Nothing names the character before the reveal:** the image's `alt` stays empty
until then, and the covered tiles are opaque blocks rather than a filter. Each tile's ink rule
is an OUTSET box-shadow, which also paints over the sub-pixel seam between two tiles; a border
inside each tile leaves a hairline of picture at some zoom levels.

**A portrait that will not load can be skipped, before any tile is open** (`skipCard`). Dead
CDN links happen, and offline the service worker never caches another origin. A skip swaps in
the next spare and restarts the bidding, since every bid was a price for the picture that is
gone. After a tile is open it is refused: the table has seen part of THIS picture. With no
spare left, the round is void. jsdom never fires `load` or `error`, so nothing gates on the
image loading; the tiles are live as soon as the round is.

**The board gives way to the button where one sits under it** (`PeekBoard`'s `fit`, 2026-12-10):
while bidding, naming and stealing, its width is capped by `100dvh - --peek-chrome`, AniFrame's
`FrameView` pattern, because on a Pixel 7 "Bid N" started at 891px and "Lock in" at 828px of
839. Bidding pins its buttons too since the free tiles, so the tiles a bid is judged on are drawn as
large as the stepper allows. Peeking and the reveal pin their button in a `StartBar` and keep the full board. Retune
`FIT_CHROME` if what sits around the board changes.

A tile that comes off while the board is on screen leaves a GHOST that lifts away (`tile-lift`,
aria-hidden, never a button), and at the reveal every tile still covered lifts off in a cascade
over the picture, which is already there with its name. Both are decoration over a board that is
already in its new state, so the bots and a screen reader never wait on them.

## Online

`hooks/usePeekRoom.js` is AniQuiz's shape: a `deal` node written once and a `game` node moved
by transactions. **The answer is in `state/deal`, a stated concession** (AniQuiz's and
AniTune's): everyone looks at one portrait, so no device may hold the name and none may not.
The image URL is the same story, since every phone must load the picture to tile it. Handlers
act as this device's seat and ignore the id `PeekRound` passes first.

`settleIfComplete` covers departures:

- a departed bidder whose turn it is passes (or, before any bid, the opening turn moves on);
- a bidder who leaves mid-peek voids the round (`result.void: 'left'`, no points either way);
- a stealer who leaves ends the round with no steal; a bidder who leaves by then changes nothing;
- below two players, the game ends.

The one-shot key names round, card, phase, turn, stealer and bid, because the view stays `round` all
game. `smoke/anipeek.smoke.test.js` covers a full three-device game with steals and all three departures.

Words the playtest strategy (`playtest/strategies/anipeek.js`) and `AniPeekGame.test.jsx`
press: the "Tiles" stepper, "Bid N", "Pass", "Uncover tile N", "Hint: <label>", "Name them",
the "Answers" radios with "Lock in", the "Your answer" box, "Skip this character", "Next
round", "See results". The headings are "<name>'s Bid" / "Your Bid", "<name>'s Peek", "Name
Them", "<name>'s Steal" / "Your Steal", "Named!" / "Missed!" / "Round Void".
