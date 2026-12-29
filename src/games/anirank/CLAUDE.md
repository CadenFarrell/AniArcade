# AniRank — design notes

Loaded when Claude works on files in this folder. Moved here from the root `CLAUDE.md`,
which still holds the cross-game architecture these notes build on (rules.js, online rooms,
presence, settings, profiles, styling).

## Board direction, scoring and the pool toggle

**AniRank's board runs top-down: slot 1 is the top of the ranking — the MOST of whatever
the axis measures.** `trueOrder` sorts *descending* to match, and every axis names its ends
`topLabel`/`bottomLabel` rather than low/high. That naming is the fix for a real bug, not
tidiness: `lowLabel`/`highLabel` said nothing about which way a vertical list runs, so the
board spent a release rendering `← OLDEST` beside the slot that held the newest show. Only
the comparator knows the direction — `rankMap` ranks by *position in the list it is handed*
and `scoreBoard` compares ranks with `<=`, so both are direction-agnostic and a future flip
means editing one line. `axes.test.js` pins labels to that line by running each fact axis's
`valueFor` through `trueOrder`; without it a flipped label pair passes the entire suite,
which is how the two drifted apart in the first place.

**Scoring is Kendall tau: every pair of cards, not the neighbouring ones.** `scoreBoard`
returns `concordant` out of `comparisons` — 45 on a full ten-card board — and that `<=`
(not `<`) is what makes a tie free, since cards sharing a value share a rank. It counted
only the nine *adjacent* pairs until a randomly-dealt board scored 6/9, which is the
measurement failing rather than the player succeeding: nine of forty-five relationships
cannot describe a ranking, and a card could sit nine slots from home and cost two points
because only its neighbours ever looked. Counting every pair is proportional, still
forgiving of one bad card (9 of 45, against 2 of 9 before), and never cascades.

That choice is also why the reveal is a slopegraph. Two lines between the player's column
and the real column cross **iff** those cards are inverted, so the crossings *are* the
points lost — the picture and the arithmetic are the same object, and nothing has to be
encoded as a number inside a cell. Every earlier attempt failed by printing a card's true
rank inside the slot it was placed in: two coordinate systems in one square, so "1 next to
6" read as a claim that ranks 1 and 6 are neighbours. `explainBoard` feeds the drawing
per-card `conflicts` (how many cards this one is inverted against, summing to twice
`inversions`) — never slot distance, which calls an unpenalised tie a mistake.

**Setup is one card of plain questions, `ModeCard.jsx`, for local setup and the lobby alike**
(settled with Caden 2026-12-26, after a playtest called the settings confusing): what are we doing,
rank what, how is it judged, which question, whose shows, then the answer in a sentence
(`modeSummary.js`). A guest's lobby shows the same card to read, and a question the host wrote travels
with the lobby's settings as `prompt`, since its id means nothing on another phone. It replaced a Format card, a "Cards
from" select, two bare tabs and two folded boxes named Opinion and Facts. Each question shows only
where it applies, and the modes are never behind a fold.

**Shows/Characters and taste/facts are both derived from the selected mode, never held in
`useState`** (`getAxis(axis)`'s `items` and `kind`), so there is no second copy to fall out of step
and nothing new in `prefs.js`. Changing one keeps the other: `axes.js`'s **`axisForPool` keeps
`kind`, `axisForKind` keeps `items`**. Every other fallback that lands on `DEFAULT_AXIS_ID` has to
go through one of them too, because that constant is a *shows* mode and would change the answer to
"Rank what?" as a side effect.

**The popular pool is asked about last, and only under facts**, the one kind it can play. Asked
first, it moved an opinion table onto a fact mode without a word. Now a mode it cannot play sends
the pool back to the table's lists, and the "not enough cards" banners offer it as a button.

**The line under a mode name renders only when `needsEndLabels(axis)`** — `kind === 'fact' ||
custom`. That rule lives in `axes.js` rather than sniffing the label for an arrow, because it
is a fact about those two groups: a built-in opinion `label` is *required* to read
top-to-bottom (see the AXES header), so "BEST → WORST" under "Best → Worst" is noise, while a
fact axis names a dimension and a custom prompt names a clause and neither says which end is
#1. `axes.test.js` pins both halves, including that every opinion label actually contains the
arrow it is trusted to have. `minCount` is a prop for the same class of reason: the count
badge reddens below what *this screen* needs, which is ten for a round and two for a tier list.

## "Any popular show" (`pool: 'popular'`)

Settled with Caden (2026-12-10): cards from the stills pack's well-known shows
(`shared/showGuess/popularPool.js`, AniFrame's and AniTune's pool), so a table with no lists
plays. **Fact rounds only** (`axes.js` `popularAllows`): an opinion round's key is the
subject's board, and nobody chose these shows; episode count and watch time are out because
the packs' numbers cover one season where a list's sum the franchise. Tier lists and the
comparison stay lists-only. The banners' "Play popular shows instead"
moves the axis through `axisForPopular`, which keeps Shows/Characters for `axisForPool`'s reason.

- **Show cards** are the index joined to the fact pack's `averageScore` by franchise key
  (`utils/deck.js` `popularShowList`), in a profile's anime shape, so `popularItems` runs
  them through the very `eligibleItems` collapse a list takes. No score is no card, never 0.
- **Character cards** are the MAIN cast of a fresh sample of shows
  (`shared/services/popularCast.js`), because each show's cast is one cast-pack file. So that
  mode shows no count up front (`null` = no badge, Start not held; kept that way, Caden
  2026-12-22), and each deal re-samples. **At most two cards from one show**
  (`POPULAR_PER_SHOW`), going over only when the board would not fill: one check dealt 3 of 10
  from a single show. A list round is not capped, since the table chose those shows.
- `services/popularDeck.js` loads at the deal: locally in `start`, online on the host in
  `startGame`; the deck then rides the room as usual. Same-origin packs only.

## The match, seat pace and the reader bonus

A round is now one stop in a match (`rounds`, `DEFAULT_MATCH_ROUNDS`; 0 is the old endless
"New ten"). `AniRankFinal` is the one screen that records history — `AniRankResults` used to
record every round as its own game. Online the host's "Next round" is `startGame(settings,
{ next: true })`, keeping totals and `matchLog/{roundIndex}` (written in the same claimed
write as the totals); a start from the lobby is a new match and clears both.

**Seat pace** (`pace: 'seat'`, local blind only) has each player place a whole board, then
pass the device — N handoffs instead of 10×N. `isSeatPace` is the one branch: `currentItem`
takes the player (their own placed count is their cursor), `pendingPlacers` waits on boards
that are not full, and `roundFinished` asks `everyonePlaced` as an open round does. The
shared cursor means nothing mid-round there, so nothing reads it.

**`READER_BONUS`** goes to the best guesser(s) of an opinion round, added AFTER the subject's
average is taken (`bestReaders`), so being read well never inflates the subject's own number.
**Who scores what is said in three places from one `copy.js`**: over the board during a taste round,
on its results with the average worked out, and in the rules sheet. A table could not tell how the
player being guessed scored (2026-12-26).

**`BoardList.jsx` draws every board, on the round's results and again on the final scores**
("Last round's boards"), from `utils/roundResult.js`. "See board" is a full-width button because a
text link was not found.

## AniRank's other half: tier lists

`anirank/tiers.js` is a second pure module beside `rules.js`, not an extension of it. A
round deals ten cards and scores one board against an answer key; a tier list takes *every*
eligible show or character, has no answer key at all, and is kept afterwards. **Building one
is local and solo; comparing them is the only part that goes online.** Locally, `format` in
`prefs.js` routes `LocalGame` to `TierMode.jsx`. Online, the host's `startCompare` moves the
room to a `tiers` view that `RoomTiers.jsx` routes (publish → compare), where each player
sends one saved list to `state/tierLists/{playerId}` and `RoomCompare` draws everyone's
`compareLists` as a matrix. Nothing in a room edits a list — a list is every show on a
profile, sorted over an hour, and a room is not where that happens — so `TierPublish` reads
lists from localStorage and only chooses one. `startCompare` writes `tierLists: null`, so a
list published two sessions ago can never be compared as if it were sent just now, and the
room stays open, because publishing is not a turn and a late arrival can still join in.

**One shape covers both views, and that is the load-bearing decision.** A list is rows, each
holding an ordered array of card ids. `format` says how the board reads them: `'tiers'` draws the
rows, `'ranked'` reads the same rows straight through as one 1..N ordering. They were two choices in
setup until 2026-12-26 and are now the board's **Tiers | Ranking** toggle, which only flips `format`,
so **the rows survive it** (Caden's call; it used to flatten and re-cut them behind a warning).

- **A ranking that never had rows is one unlabelled row** (`isUntiered`): every ranking saved before
  the toggle, and an empty default list flipped to Ranking, whose cards would otherwise all be filed
  under S. Showing one as tiers cuts it into five even rows, once.
- **Ranking shows numbers only, and a card's tier follows from its number and the row SIZES**
  (`moveInRanking`; Caden, 2026-12-26, replacing "join the row of the card you drop it on"). With 2 in
  S and 3 in A, moving #7 to #1 makes it S and pushes the old #2 into A. A new card makes the row
  owning that number one bigger, a removed one makes its row one smaller, and empty rows stay empty.
- **A line shows where each tier ends, and dragging it moves the cutoff** (`CutoffLine.jsx`,
  `hooks/useCutoffDrag.js`, `moveCutoff`; Caden, 2026-12-27). Without it, shows added near the top all
  went into S with nothing saying S was growing. A line pushes the ones it meets, so an empty tier's
  line sits right under the one above it. A ranking that never had rows has no lines yet. "Hide tier lines"
  (`hideLines`, kept on the list) is for people who only want the numbers: the rows keep their sizes.
- A comparison reads the view a list was left in: a row's cards tie in Tiers and have places in Ranking.
- Naming a list offers one name in grey, which Tab takes (`listNames.js`, `ListNameInput.jsx`). A dropdown of
  four lasted a day (Caden, 2026-12-27). A new opinion axis needs a line in `listNames.js`.
- `prefs.js` `setupFormat` reads a remembered `'ranked'` as the tier list.

The tray is derived (`trayCards`),
never stored, for the reason `unplacedCards` is.

**Cards are stored by folded key, never by AniList id, and never as objects.**
`normalizeProfile` runs `dedupeProfileAnimeList` on *every* read, rewriting an entry's `id`
and `title` to the best member of its franchise — so a list keyed on `anime.id` loses
entries between two sessions with no import in between. The ids are the ones `utils/deck.js`
already stamps (`franchiseTitleKey` / `characterNameKey`), which is also why a list and a
round can never disagree about what one card is. Storing objects instead of ids is the other
trap: `aniguess_profiles` is already several hundred KB on the same origin and
`storage.setItem` swallows a quota failure, so `useTierLists` reads back after every write
and surfaces a banner rather than letting an hour of sorting vanish quietly.

**`compareLists` deliberately does NOT reuse `scoreBoard`,** and reusing it looks free.
`scoreBoard` measures a board against an answer *key*: `rankMap` collapses the key's ties and
`ra <= rb` forgives them, so only one side's ties cost nothing. That is right when one side
is the truth. Two people's tier lists are equals, and a measure that changes when you swap
the arguments is not a measure of agreement — so both sides' ties are forgiven, which is the
same generosity stated symmetrically. `tiers.test.js` pins that with an explicit
swap-the-arguments test. What it *does* inherit is per-card `conflicts` as the blame metric,
for `explainBoard`'s reason plus one more: it is the only measure that survives comparing a
tier list against a ranked one, where "tier 2" and "position 2" are not the same claim.
A consequence the compare screen has to say out loud: a card can carry conflicts while
sitting in the *same* row on both lists, because everything that moved past it is an
inversion and conflicts blames both ends of one.

## "This or that": the guided ranking (`duel.js`)

Asked for by Caden (2026-12-26): it is hard to tell your own top 5 apart. The third list format,
`'duel'`, asks easy questions and works the order out. Same storage, picker and comparison as the
other lists; `DuelBoard.jsx` routes on `duel.js`'s `nextStep`, which reads everything off the
saved list, so a half-finished ranking resumes on the same question.

- **Piles come before picks.** A or B only says which is better, never how good, so scores from
  picks alone would always run 10 to 1. The pile sets a card's score range (`SCORE_RANGE`), and
  ordering inside a pile takes far fewer picks than ordering the lot (binary insertion).
- **Only Love is put in order without being asked.** The lower piles wait behind a button, because
  nobody finishes 200 picks about shows they feel nothing for.
- **A pile not fully in order has no places or scores, and its cards tie** (`rankOf`): a comparison
  must not claim an order nobody gave.
- **The top `CHECK_TOP` of Love are asked about twice**, two disagreements to swap. The repeat wears a
  "Double-check" badge, its own heading and "Ahead right now" on the higher card (`step.ahead`): with
  only a line of small print, players took it for a bug (2026-12-28). `duel.test.js`
  measures that it brings the top five closer to the truth when one tap in twenty is wrong.
- **It is always about favourites**, so "Which question?" is skipped: `best` for shows, `favchar`
  for characters. "Love it" is no answer to who wins a fight.
- **Its cards are the owner's own list**, never the table's shared pool, unlike the other formats.
- `publishedList` drops how a list was made before it goes to a room; `chosen` can be hundreds of names.

## The tier board: dragging (`hooks/useTierDrag.js`)

**Drag is the main way to place cards, tuned for a mouse; tapping is the quiet backup and the only
keyboard path** (Caden, 2026-12-26). Both end in `moveCard` / `moveInRanking` with a row and an
index, and a tap on a placed card means what a drop on it means. dnd-kit's `KeyboardSensor`
activates on Space/Enter, the same keypress that fires a button's click, so tiles are real
`<button>`s instead, and each row's letter becomes a "Place in S" button while a card is held.

- **Cards slide apart where the card will land.** Sortable only does that inside one row, so a card
  over another row, or lifted from the strip, is put into a `draft` list that the board draws.
  Nothing is saved until the drop, which is one move on the real list.
- **Where it lands is read off the page at that moment** (`targetAt`, with the maths in
  `utils/tierDrop.js`), never from dnd-kit's `over` or its measured boxes: rows shift as one grows a
  line, and `over` is as old as the last render. A quick flick used to land nowhere.
- **The mouse release ends the drag by itself** (`finish`). On a very quick flick dnd-kit never calls
  `onDragEnd`, which left a card in the air and the page scrolling.
- **On a phone the unplaced strip is pinned over the board** (`TierTray.jsx`), so it is asked before the rows it
  covers. dnd-kit's auto-scroll is off because the strip lies in its bottom trigger zone: lifting a
  card scrolled the board away. The hook scrolls near the top bar and just above the strip.
- **The whole board and some unplaced cards share the screen** (Caden, 2026-12-27). From 1024px the strip
  stands beside the board, below that under it, and `useBoardFit.js` picks the card size at which every row
  fits (`utils/boardFit.js`), counting second lines, down to `CARD_MIN` and then it scrolls. A phone fits the
  empty board only. The size is CSS variables on the page, so board, strip and the card in the air never
  differ. It is worked out from the saved list, never a drag's draft, or the target would move mid-drag.
  Ranking's unplaced cards take the size Tiers would give them, so switching views changes nothing there.
- **The strip's edge facing the board drags to resize it** (`useStripSize.js`), kept per device. The heading is
  one line because every line up there makes the cards smaller. Styles are `TierBoard.css`, outside the hub's budget.
- **Enter in the strip's search picks up the first card shown**, and the search has focus again once
  that card is placed (Caden, 2026-12-27): type, Enter, click a row. A mouse only, or a phone's
  keyboard covers the board.
- **Every tile is one size** and slides with `CSS.Translate`, or cards stretch into each other's boxes.
- **A finger holds a card (220ms) to lift it, so no `touch-none` on tiles**: a swipe has to scroll.
  `MouseSensor` needs its few pixels of `distance` or it swallows the click.

jsdom cannot drag. `playtest/browser/drag.spec.js` does; look at a change here in a real browser too.

**`utils/tierTone.js` is the one place red-at-the-bottom is semantic rather than vibe.**
`index.css` assigns lime = yes/correct and red = no/wrong; a tier list's top row *is* the
shows you say yes to. Every other ordered list in the app has no good/bad axis, which is why
`rail.js` steps one accent instead. Its ladder is five rungs *because* the default board is
S/A/B/C/D — a six-rung ladder made the middle row skip solid amber and come out olive — and
each rung carries its own text colour, because a solid ink rung takes `text-paper` while a
knocked-back /45 tint over paper is mid-tone and takes `text-ink`.

## Recent deals

`buildDeck` reaches for cards dealt lately last, this match's earlier rounds included, then shuffles
the ten again so a repeat is not always a blind round's last card. Tier lists take the whole pool and
are not touched.

## Resume (one device)

AniRank's match is saved on the results between two rounds too, with the running totals and log. The shared
rules: `.claude/rules/shared-screens.md`.
