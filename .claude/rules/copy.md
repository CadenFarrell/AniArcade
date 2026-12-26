---
paths:
  - "src/**/howTo.js"
  - "src/**/help.js"
  - "src/**/prefs.js"
  - "src/**/modes.js"
  - "src/**/*.jsx"
---

# Words on screen

Caden's friends skipped the long directions (playtest, 2026-12-26). A first-time player should be
able to play from what the screen says, without anyone explaining.

- **Say what to do first.** One idea a sentence, about 15 words at most.
- **One line of help per setting:** what it does. The reason goes in Detail (`more`), in one short
  sentence, or is cut. Never explain how the app works inside.
- **A warning says what is wrong, then the fix.** "Someone has no anime list. They can add one, or…"
- **One word per thing:** list, show, character, turn, round. Not import, title, clause, go, seat,
  pool. "The game" checks an answer; "the others" or "the table" decide.
- **Buttons name the action, in sentence case:** "Add my list", "Try again".
- **Write like a person.** Signs of AI writing to leave out (from Wikipedia's "Signs of AI
  writing", plus our own habit of dashes): an em dash joining two sentences, "not X, but Y",
  a list padded to three, a trailing "-ing" clause, "serves as" or "features", drama ("Sudden
  death", "the fake walks"), and a closing line that only repeats the point.

**Rules sheets (`howTo.js`) have a budget**, checked by `hub/howTo.test.js`: 20 words a line and
150 a sheet. Over it, cut a rule the screens already explain. Never raise the number. Numbers still
come from `rules.js` and `prefs.js`.

**Before changing a heading or button**, grep `playtest/strategies/`, `playtest/core/`, `smoke/` and
the tests: the bots find things by their words. This is about words players read. Code comments
keep explaining why, at length (root `CLAUDE.md`).
