---
name: playtest
description: Playtest AniArcade's games — run the bot layers (local jsdom, online on the emulator, real Chrome), read the report, replay failures by seed, review the screenshots, and write up bugs plus UX, clarity and fun notes. Use when asked to playtest, smoke-test the games, or check how a game plays or looks. Optional args, a game id (aniguess, anitune, anirank, anifake, aniwave, anitag, aniquiz, aniturf, anipeek, aniout, aniname, anichain, anidraft, aniframe, anisketch, anidodge, aniact) and/or a layer (local, online, browser, all).
---

# /playtest

You are the playtester. The bots in `playtest/` do the mechanical part — they
play every game to its results screen many times and catch crashes, dead
ends, console errors, broken text, desyncs, layout and accessibility issues.
Your job is to run them, trust-but-verify what they report, and add what no
bot can: whether a screen is clear, whether a game is fun, what a new player
would trip over.

Read `playtest/core/driver.js`'s header first if you have not this session —
it says how a run works and what each failure kind means.

## 1. Start from the cloud's run, not a local one

The layers run on GitHub after every push and nightly (`.github/workflows/playtest.yml`),
so the usual starting point is the latest Playtest run's result: the no-token commands
in `playtest/CLAUDE.md` give each job's conclusion and each failing game/layer's
annotation (its first failure and replay command). A "cancelled" sweep was replaced by a newer
push's, which played its changes too: read that one. For screenshots, the run's
`playtest-*` artifact has the full report: ask Caden to download it from the run's page
and unzip it into `playtest-report/` here, then continue from step 2. To play something
the last run didn't cover, Caden presses "Run workflow" on the Actions tab (a layer and
game); Claude can't trigger it without a token.

Run locally only the local layer for one game, or a one-seed replay of a failure
(step 3), and always in the background, never as a foreground wait. A full local sweep, the
online layer or the browser layer only when Caden explicitly asks for one, and then
the notes below apply.

## 1b. A local run, when asked for one

Default `npm run playtest:changed`, or what the args asked for (a game, a layer,
or "full", which is `--layer all`). `--changed` plays each layer only on the
games its changes since that layer's last green full sweep reach
(`playtest/core/changed.js`, baseline in `playtest-report/baseline.json`), and
skips a layer nothing reaches: a one-game change is minutes, not two hours.
Shared code still reaches every game.

Before a long run, check free RAM. Under ~6 GB, ask Caden to close apps first:
Claude Code kills idle background shells when memory runs short, and twice
killed a whole `--layer all`. Don't pass `--workers 1` when there is room, since
run.js picks the count itself, and one worker doubled the browser layer.

```bash
npm run playtest -- --changed                                # default: every layer, only what changed
npm run playtest -- --layer local [--game X] [--runs 20]   # jsdom, ~3–4 min for all games
npm run playtest -- --layer online [--game X] [--runs 3]   # emulator; minutes, grace-window waits
npm run playtest -- --layer browser [--game X] [--runs 2]  # Playwright: phone, desktop, drag, online
npm run playtest -- --layer all
```

The online layers need the Firebase emulator. `run.js` reuses one already
listening on :9000/:9099 and otherwise starts its own. Never point anything at
`.env.local`'s production Firebase.

## 2. Read the report

`playtest-report/summary.md` (text, read this) and `index.html` (the same with
screenshots). Per game and layer: pass/fail, screens reached, settings and
player counts covered, failures with a one-line replay command, findings.

## 3. Triage every failure — bot or game?

Replay it: `npm run playtest -- --layer local --game X --seed N --debug`
(`--debug screens` also prints each screen's text and controls).

- **stuck / no-progress / loop** — usually the STRATEGY no longer matches a
  screen (a renamed button, a new step). Confirm by reading the screen dump;
  if the game offered a way forward the bot missed, fix the strategy in
  `playtest/strategies/<id>.js`. If the screen really has no way on, that is a
  game bug.
- **console-error, bad-text (NaN/undefined/[object Object]), crash, desync** —
  almost always the game. Find the component and the cause.
- **blocked** — Start refused a scenario. Correct if the setup screen says why
  (too few shared shows); a bug if it gives no reason.
- Online runs replay the table and settings but not the timing — rerun twice
  before calling something flaky.

## 4. Look at the screens

Open the screenshots in `playtest-report/shots/` with Read, phone first —
every game, every distinct screen. For each, ask: what is this screen asking
me to do, and is that obvious in two seconds? Is anything cramped, cut off,
overlapping, or off the edge? Does the copy match what the game does?

Use the findings list for what the measurements caught (`overflow-x`,
`offscreen`, `target-size`, `clipped-text`, `below-fold`, `axe:*`); use your eyes for what
they cannot. The shots are full-page, so they never show the fold: `below-fold`
is the one that does, naming a screen whose main button (a full-width solid
`Button`) starts under the viewport's height as the screen opens.

Open Chrome only for something that needs live interaction a screenshot cannot
show (an animation, a drag, a timer's feel). One tab, on the preview build the
browser layer serves (port 4199, or the pair run.js printed), closed in the same turn — never by seeding
localhost:5173, which holds Caden's real profiles.

## 5. Judge the play

From the run records (`playtest-report/<layer>/<game>.json`): score spreads in
the end-screen text, how many steps a game took, how often each screen came up
(the `screens` counts). A round that always ends the same way, a screen players
sit on for twenty steps, a mode nobody reaches — say so, with the numbers.

## 6. Write it up

`playtest-report/review.md`, per game:

- **Bugs** — confirmed, with the replay command and the file/line at fault.
- **Bot fixes made** — strategy changes, and why each was the bot's fault.
- **UX and clarity** — screen by screen, with the screenshot path.
- **Fun and balance** — with numbers from the records.
- **Not checked** — anything the layers did not reach.

Then summarise for Caden in chat. **Ask before fixing any game code** — the
review is the deliverable; fixes are a separate decision.
