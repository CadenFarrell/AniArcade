# AniAct — design notes

Loaded when Claude works on files in this folder. The cross-game architecture these notes build
on (rules.js, online rooms, presence, settings, profiles, styling) is in the root `CLAUDE.md`.

## The game

`games/aniact/` (id `aniact`) is team charades. Red and Blue take turns; one player acts a card,
**only their own team guesses**, and a card named before the clock is one point. Most points wins,
and a tie is a draw. It was Caden's idea (2026-12-27), and the spec round settled:
- teams, with a point for guessing in time (no speed bonus, no stealing by the other team);
- cards are characters, shows and famous moves;
- silent, with a "Sounds allowed" setting (noises, never words). The app cannot hear, so every
  acting screen says the rule and the table polices it;
- online for a table that can see each other. Nothing in the app shows anyone, so the lobby says so
  first.

**Both teams always get the same number of turns** (`turnsFor`): twice the bigger team's size, per
time round. On an uneven table somebody on the smaller team acts again. That is why the settings card
says how often each TEAM acts instead of using `LapsSetting`, whose "everyone once" would be untrue.

The actor picks one of three. The clock starts on "Start acting", never at the pick, so nobody loses
time propping a phone up.

## The moves deck (`moves.js`)

Handwritten, since no data source has moves, and every one checked against its show's Fandom wiki
(2026-12-31, Caden's rule: fix or drop what the wiki cannot confirm). `moveSources.js` names the page
for each, `moves.test.js` fails a move without one, and `node scripts/check-moves.js` reads them
again (`--find <wiki> "phrase"` looks for a new one). A dropped id is never reused. The rules for an entry are in the file's header: a body
can act it, it is on screen in the anime, a doubtful name is left out, and no two moves share an
answer (`moves.test.js`). A move belongs to a show by the START of a list title, in whole words
(`isShow`), so "Naruto" covers "Naruto: Shippuden" and "Demon Slayer" covers its arcs. It is not
`franchiseTitleKey`, which is too exact for the ways one show is titled across lists.

## The deal and the judge (`deal.js`)

- One card of each kind wherever the lists allow; a kind with nothing left is filled by the others.
- Inside a kind: cards the actor and a teammate both know, then the actor's, then anybody's. Main
  characters before the rest, and cards dealt lately last. A lean, never a filter.
- Each kind has its own judge: `nameMatch.js` for characters, `titleMatch.js` for shows (with the
  other shows on the table's lists as lookalikes), and the entry's names for moves.
- Guessers are told the KIND when the acting starts, and never the show.

## Who holds what

**The card is never in the game until the turn is over.** Online the offer and the pick are in
`secrets/{actorId}`, dealt, judged and revealed by the actor's own phone (AniSketch's rule), stamped
with the game, turn and deal. So an actor who leaves voids the turn. A team below two active players
ends the game (`enoughPlayers`): nobody could act and guess.

"They said it" is the actor's online: a table on a call shouts as often as it types. It credits a
name only when one teammate could have guessed, otherwise "their team", and the guessers' awards skip
turns with no name.

Locally the device goes to the OTHER team while somebody acts. They know the answer without spoiling
it, and they are the last people to be generous. The answer is behind "Peek at the answer" (two
seconds), since left up it would be read over a shoulder.

## Screens and words

The bots and tests press these: "Act out <name>", "Start acting", "They got it", "They said it",
"Skip turn", "Your guess" / "Guess", "Next turn", "See results". `TurnFrame.jsx` lists the headings.
The teams' faces show only while an online table waits for a pick; everywhere else `TeamScores` is
`compact` and a card is a row (`CardFace`), so every screen fits a 375x667 phone without scrolling. The accent is the decorative `--color-pop-pine`.

## Resume (one device)

The offer is saved beside the game, and the acting clock resumes where it was. The shared
rules: `.claude/rules/shared-screens.md`.
