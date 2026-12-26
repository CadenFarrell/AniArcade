# AniOut — design notes

Loaded when Claude works on files in this folder. The cross-game architecture these notes
build on (rules.js, online rooms, presence, settings, profiles, styling) is in the root
`CLAUDE.md`.

## The game

`games/aniout/` (id `aniout`) is "who doesn't belong". Each round deals a grid of characters
(`cards`, 5–7, default 6) from the seated players' lists. All but one share a hidden
connection. Everyone picks the odd one out in secret, then, with `reasons` on, picks why the
rest belong from four sentences. A right pick scores `PICK_POINTS` (2). A right reason adds
`REASON_POINTS` (1), but only beside a right pick, so a lucky tap is worth less than knowing.
There is no timer and no speed bonus, because neither is fair on one passed-around device.
This is an original design, settled in a question round (Caden named it and chose secret
picks; the connections and scoring were left to Claude). Keep the pick-then-why loop as its
core.

## Connections (`connections.js`)

**Rule kinds** are what a round can be about: same show, studio, debut year, source and Japanese
voice actor (`ROUND_KINDS`), plus genre and tag (`backup`). "Odd one out" reaches for those two only
when the five run out (Caden, 2026-12-26): what counts as either is arguable, so a round felt like it
had two answers, but without them a table with about 20 shows could hardly fill a game (from 40 up
none is needed). "Groups of four" uses all seven. Every odd-one-out round prints what it could be
(`cluesFor`, never on a custom board), and its decoys come only from that list, or the list would
rule a decoy out unread. **One backup round puts genre and tag on the list for the whole match**:
named only where they apply, they would give the answer away. **Check-only kinds** are gender, role, format and hair colour: a
round is never built on one, but every round is checked against them. Gender and hair matter
most, because every portrait shows them. Each card carries `vals[kind]`, an array of
`{ key, label }` or `null`.

**Hair** (2026-12-02) comes from the pack's character `looks` (pack-v7, DeepGHS, about a
quarter of the pack's characters), one or two colours a card, compared as a set like genres
(Eren, brown and black, does not stand out among five black-haired cards). It is `oddOnly`:
"Groups of four" skips it (`BOARD_KINDS`), because its uniqueness search counts four cards
unknown on a kind as possibly sharing a value, and with most cards unknown on hair that would
make nearly every board look like it had a second sort.

**Null means unknown, never "none".** Every check treats an unknown conservatively.
`weight` sets how often a kind is reached for. Source has few values and most anime are manga,
so it is light. The same-show round is the easy one and is capped at ⌊rounds/4⌋. A kind never
comes up twice in a row when another kind can be built.

Every reason sentence starts "All …". The bot tells reasons apart from characters by the
radio's "Reason: " name, never by "All", because a character can be called All Might.

## The deal: exactly one answer (`deal.js`)

`validRound` is the whole difficulty of the game. It runs three checks:

1. **The rule holds.** The five share the value, and the odd one is KNOWN to lack it.
2. **The odd one stands out on nothing else.** Every value the five share, the odd one shares
   too. This gives one true reason, and the odd one is never also "the only woman". A same-show
   round skips the show-level kinds here, because five Naruto characters also share Naruto's
   studio and year, and that difference IS the show.
3. **No other card stands out on anything.** If a card is unknown on a kind where the other
   five agree, the round is refused. A player who knows what we don't could rightly pick it.

**A show-level rule draws its five from five different shows** (`pickGroup`), so "same show"
can never stand in for "same studio".

**The odd one is a near miss.** Candidates are sorted by how much they share with the five,
so the odd one tends to be a stranger who almost fits. The search has fixed budgets
(`BUCKETS_PER_KIND`, `GROUPS_PER_BUCKET`, `ODD_SAMPLE`, `ODDS_PER_GROUP`). On the playtest
fixtures, a three-player deal takes about 10–20ms.

**Fresh faces come first.** If a list is too small, a face may repeat among the five, but
the same character is never the odd one twice in a game. Faces this device dealt in its last
few games come before that (`recent`, `shared/utils/recentDeals.js`), as a tier, never a filter.

**"Shared characters first" is a lean, not a gate** (the `sharedOnly` pref, 2026-11-04). A game
dealt only from characters on every list almost never fills on real lists (a non-show round
wants five of them from five shows plus a sixth one fact away), so the option refused to start
for nearly every table. `dealGame` now tries the shared pool, and when it falls short deals
from everyone's lists and marks `sharedFallback`, which the status line says out loud.

`deal.test.js` checks every dealt round against an independent `cardsOut` written from the
rules' text, so `validRound` cannot vouch for itself.

**Decoy reasons** (`decoysFor`) are "All <value>" for a value at least one of the five is KNOWN
to lack, because an unknown could make the sentence true. The most plausible decoys come
first (a value most of the five hold), with one per kind before any kind repeats.

**Short lists say so.** `dealGame` returns `{ error, found }` instead of dealing fewer rounds.
Setup and the lobby keep a trial deal of the table as it stands (`copy.js`'s `setupStatus`),
because nothing short of dealing tells you how many rounds a list holds. `ShortBanner` lists
the fixes, and the bot's `fixBlocked` applies them, opening the More settings fold first.

## "Groups of four" (`groups.js`, 2026-11-13)

A second game on the settings card (`mode: 'groups'`, a whole match one or the other; Caden
chose secret sorts and a per-match setting). A board is 16 characters in four hidden groups of
four; each player sorts it in secret, and `boards` (default 3) is the match. **Odd one out
stays the default**, so a saved table keeps the game it knows.

**What counts as a group is the rule the table is told: something those four share and NO
other card on the board has.** "Any four sharing any value" could not work: broad values
(most anime are manga, half a board is women, "Action") nearly always allow a second sort,
and almost no board would deal. From that rule, `validBoard`:

1. **Each dealt group is tight**: its four hold the value and the other twelve are KNOWN to
   lack it.
2. **The sort is unique**: every four-card set that could be a tight group on ANY kind
   (check-only gender, role and format included) is a candidate, an unknown counting as
   possibly holding the value and four cards unknown on a kind as possibly sharing an unseen
   one. An exact-cover search over them (bitmasks, stop at 2) must find exactly one
   partition. A red herring (a studio-group card from group B's year) is allowed, and is the
   puzzle, as long as only one whole sort survives.

`groups.test.js` checks dealt boards against an independent brute force written from the
rule's text, not from `candidateGroups`. **Tags and voice actors come only from the pack**,
so a board needs it: on the playtest fixtures with the pack, tables of one to three deal three
full boards every seed in 3–12ms; with no pack, none. The cards known on every rule kind are
tried first (`buildBoard`'s `sure` tier). A list that cannot hold four groups gets a board of
three (`BOARD_GROUPS`); fewer than that is `{ error, found }` and the usual banner.

**Scoring**: `GROUP_POINTS` (2) per group matching a true group as a set, `REASON_POINTS` per
right reason beside a right group (reasons on: the board's true sentences among two decoys,
`decoySentences`, false of every group). Getting all but one group right means all of them,
so a sort scores 0, …, n−2 or n groups. `correct` is the whole board and `reasonRight` every
reason too, so the reveal sound, history and awards read both modes. A board's log line
carries `sorted` (groups right per player) instead of `picks`, so the three awards that quote
a wrong card skip it, and the rest say "board 2" for "Denji". The house rule of five good
awards held, so the groups feat is "Full marks" with its own words, not a sixth title.

**Screens**: `SortBoard` (tap four characters, toggles named by name, "Make group"; the last
group makes itself; a row's "Undo group A"; each row's reasons are "Group A reason: …") and
`BoardReveal` ("The Groups": each true group's sentence and cards, then "n of 4 groups" per
player). Headings "Sort the Board" / "The Groups", "Next board". Rows are told apart by
letter, never colour. `smoke/aniout.smoke.test.js` sorts a board on three devices, passing
the host a synthetic pack.

## Typed reasons (`reasonStyle: 'type'`, 2026-11-29)

Caden asked for a way to give the reason without multiple choice, because four sentences can be
worked out by elimination. With "Type it" on, each set carries `style: 'type'`, no `reasons`, and
`answers`: the folded key words a right reason must contain (`connections.answersFor`: the
studio, genre or tag as written, the year's digits, the source's word, the show's title and its
distinctive words, the voice actor's name and its parts). `reasonMatches` checks whole words
after `words()` folds case, accents and punctuation, and allows a plural on the last word ("light
novels"). It is generous about everything except the key word itself: "same studio" names the
kind of link without knowing it, so it is a no.

**The table overrules, and that is why the check never has to be clever.** `acceptReason` (the
reveal only, a typed set, a right pick or group whose reason the app marked wrong, never by
the reason's own writer, `byId` null locally) toggles `accepted` and moves the score by
exactly what grading the pick again says, so Accept then Undo nets out. One `grade()` scores
the reveal and every accept, so the two can never disagree. A typed sort keeps per-group lists
(`rightGroups`, `matched`, `accepted`) indexed like its `groups`. The playtest bot types
"studio" and presses neither Accept nor Undo.

`style` lives on each SET, not only on the deal, because a choose-style match can hold a custom
board whose cards supply no decoys. That one round is typed, and its hint says so.

## Custom boards (`boards.js`, `customBoards: 'off' | 'mix' | 'only'`, 2026-11-29)

Players build boards for either game in `BoardEditor` ("Your boards", under the settings card,
shown to every phone in a lobby). The characters come from the anime lists on the device
(`cardPool`, searched by name, never typed in). The maker writes the connection and, optionally,
"Answers that count". Boards are stored under `aniout_custom_boards` and normalized on every
read (`normalizeBoard`, which refuses anything the deal could not play).

- **A custom board is its author's word:** `validRound` and `validBoard` are not run on it.
- **The maker sits it out** (`set.authorId`, `rules.isAuthor`): `stillToPick`,
  `settleIfComplete` and the submit gate all count `playingIds`, and `submitPick` refuses the
  author.
  - **Matching the author:** locally `seatBoards` matches the board's folded `author` name to a
    seat. Online `roomBoards` credits a board to the seat that published it.
  - **When a board is dealt:** only if someone else can play it (`playableBoards`).
- **"mix" and "only":** "mix" splices as many of this mode's boards as fit into the match at
  random places and deals only the rest. "only" is nothing but boards, capped at `MAX_CUSTOM`.
  With none, `{ error, custom: true }` comes back, and the status line says to build one
  rather than showing the short-list banner. Least recently played boards go first
  (`recentDeals` under `aniout-boards`).
- **Decoys:** in a choose-style match a board's decoys come from its cards' pool facts. A
  decoy that would pass as the author's own answer is dropped.
- **Online, boards travel in `state/`:**
  - **Whether boards are wanted:** the host's settings stay on its device until Start, so the
    host writes `state/boardsWanted`.
  - **Publishing:** while that is true, each guest writes its own boards to
    `state/boards/{seat}`. It clears them when the flag goes false.
  - **At Start:** the host's deal reads them, and `startGame` clears the node.
  - **Why `state/` is fine here:** AniOut's answers are already in `state/` (the concession
    under Screens), so this hides nothing less than the deal does.
  - **No rule change:** `database.rules.json` needed none.

## Where the facts come from (`utils/pool.js`)

`cardPool` builds on `characterOwners` and keeps pictured characters only (`hasPortrait`, now
in `shared/utils/characterPool.js`). Facts are read **from the player's import first, then the
fact pack**, AniPeek's `hintsFor` order. Lists imported before the show stats existed carry no
studio, source or format, and neither do the playtest fixtures, so the pack fills them. Tags
and voice actors come only from the pack, so those rounds are only dealt from shows the pack
covers.

- **Year** is the debut year: the list's `seasonYear`/`startDate.year`, then the pack's
  `startYear` (the same earliest-season fold), then its `seasonYear`.
- **`TAG_SKIP`** drops cast-census and rating tags ("Heterosexual", "Primarily Teen Cast"),
  which read badly as a reason.
- Setup holds Start while the pack loads, because the pack supplies most of what a round is
  built on.

## Screens

- **Cards show the portrait and name only.** The show and each card's value appear at the
  reveal, because knowing the shows is the game. The portraits are in colour.
- **Locally**, the device is passed round. `LocalRound` follows AniQuiz's `holding` pattern
  (`stillToPick(...)[0]`, a `Handoff` whenever the next picker is not the holder), and a table
  of one gets no handoff.
- **Online**, the deal and the picks are in `state/`. This is the stated concession AniQuiz and
  AniPeek make: everyone sees the same cards, so nothing can be hidden from some devices and
  not others. The screens hide picks until the reveal.
- **Departures.** The gate counts the active roster, and `settleIfComplete` reveals when the
  last missing player leaves (never with zero picks in). Below `ONLINE_MIN_PLAYERS` (2) the
  game ends. The one-shot key names the round and the phase.
- **Tests.** `smoke/aniout.smoke.test.js` covers a three-device game, a departure mid-pick and
  the end below two.

The playtest strategy (`playtest/strategies/aniout.js`) and `AniOutGame.test.jsx` press these
words:

- the "Characters" radiogroup (by character name)
- "Reason: …" radios
- "Lock in", "Next round", "See results"
- "I'm <name> — ready" (handoff)
- the headings "Who's Out?" / "Who Was Out"
- in "Groups of four": character toggles, "Make group", "Undo group <L>", "Group <L>
  reason: …", "Next board", the headings "Sort the Board" / "The Groups"
- typed reasons (Accept and Undo are `AcceptReason.jsx`, a full button since players missed the small one): the "Why do the rest belong?" box, the "Group <L> reason" boxes, "Accept
  <name>'s reason" / "Undo accepting …"
- custom boards: "+ Odd one out board", "+ Groups of four board", "Add a character", "<name> is
  the odd one out", "What the rest share", "Answers that count", "Save board", the "Your own
  boards" group's "Off" / "Mix them in" / "Only these"

The game's ink is the decorative `--color-pop-moss` (index.css), wired into every accent map
beside `plum` and `slate`.
