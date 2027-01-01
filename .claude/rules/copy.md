---
paths:
  - "src/**/howTo.js"
  - "src/**/help.js"
  - "src/**/prefs.js"
  - "src/**/modes.js"
  - "src/**/copy.js"
  - "src/**/words.js"
  - "src/**/awardMeanings.js"
  - "src/**/*.jsx"
---

# Words on screen

Caden's friends skipped the long directions (playtest, 2026-12-26). A first-time player should be
able to play from what the screen says, without anyone explaining.

**The test, for every line:** picture a friend who has never played, on this screen, just after
their last tap. Do they know what happened and what to do now? Then read it aloud. If nobody would
say it across a table, rewrite it. Clear beats short: add words when a line could be taken two ways.

| Instead of | Write | Why |
|---|---|---|
| The opener can’t pass. | You go first, so you can’t pass. | Talks to the player and gives the reason |
| One guess each — worth 3 now | One guess each. A right guess is worth 3 now. | Says what is worth 3 |
| Could not sync with the room | Couldn’t reach the room. Check your connection. | What went wrong, then the fix |
| Pick a slot. It is final. No moves. | Pick a slot. You can’t move it afterwards. | Not chopped into fragments |

- **Sound like one person talking.** Say "you", use contractions, and join ideas with "so",
  "because" or "but" when they belong together. A row of tiny sentences reads like a robot too.
- **Leave the jokes alone.** Award names are meant to be funny; the line under one must be plain.
- **Say what to do first.** One idea a sentence, about 15 words at most.
- **One line of help per setting:** what it does. The reason goes in Detail (`more`), in one short
  sentence, or is cut. Never explain how the app works inside.
- **A warning says what is wrong, then the fix.** "Someone has no anime list. They can add one, or…"
- **One word per thing:** list, show, character, turn, round. Not import, title, clause, go, seat,
  pool. "The game" checks an answer; "the others" or "the table" decide.
- **Explain a game's own word or don't use it.** Written as: questions (not fact pack), safe
  squares (not footing), second vote (not runoff), bet (not wager), guess (not dial or declare).
  Error messages and award lines count as text too.
- **Naming a setting? Put it in quotes exactly as its label reads:** change “Frames from” to “Any
  popular show”.
- **Buttons name the action, in sentence case:** "Add my list", "Try again".
- **Write like a person.** Signs of AI writing to leave out (from Wikipedia's "Signs of AI
  writing", plus our own habit of dashes): an em dash joining two sentences, "not X, but Y",
  a list padded to three, a trailing "-ing" clause, "serves as" or "features", drama ("Sudden
  death", "the fake walks"), and a closing line that only repeats the point.

**Kachi talks in the first person** (the logo's girl, `shared/components/Kachi.jsx`): a cocky arcade regular.
The instruction comes first and is as plain as any other line; after it, one short cocky sentence at
most, or none. She teases about beating you, never about your list, a loss or an error.

**Online, read each line as the player it is about.** Most round screens are shared with local play, so
"You" dropped into a sentence written for a name breaks it ("You is out", "Waiting for You"), and
a watcher or a guest gets told to do what only someone else can. `onlineWording.test.jsx` renders these.

**Rules sheets (`howTo.js`) have a budget**, checked by `hub/howTo.test.js`: 20 words a line and
150 a sheet. Over it, cut a rule the screens already explain. Never raise the number. Numbers still
come from `rules.js` and `prefs.js`.

**Before changing a heading or button**, grep `playtest/strategies/`, `playtest/core/`, `smoke/` and
the tests: the bots find things by their words. This is about words players read. Code comments
keep explaining why, at length (root `CLAUDE.md`).
