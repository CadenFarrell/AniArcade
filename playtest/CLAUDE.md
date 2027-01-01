# Playtest bots — internals

Loaded when Claude works on files in this folder. Moved from the root `CLAUDE.md`, which
still holds the cross-game architecture these notes build on.

```bash
npm run playtest                                   # local, jsdom, every game × 20 seeds (~4 min)
npm run playtest -- --game anitag --seed 7 --debug # replay one run exactly (--debug screens: dump each screen)
npm run playtest -- --layer online                 # devices in one room on the emulator (reuses a running one)
npm run playtest -- --layer browser                # Playwright: phone (odd seeds) + desktop (even), axe, layout, drag, online
npm run playtest -- --layer browser --sizes        # the same plus a tablet both ways up and a 1080p monitor (nightly on GitHub)
npm run playtest:all                               # all three, then the report
npm run playtest:changed                           # all three, only the games the diff since each layer's last green sweep reaches
npm run playtest -- --game anitag --chaos          # local: every run leaves mid-game and comes back ("Resume Game?")
npm run playtest -- --shards 1                     # local/online in one process (default: picked by free RAM)
```

**Where they run: on GitHub, not here** (`.github/workflows/playtest.yml`, `ci.js`; since
2026-12-17). Every push to main plays, layer by layer, the games reached by everything since the
last commit that layer was green on (the
browser layer split over five machines with Playwright's `--shard`, the online layer over three
by whole games: `PARTS` in `core/baseline.js`); every night plays
everything, except a layer nothing has reached since its last green nightly; the Actions tab's "Run workflow" button plays a
chosen layer and game. The laptop runs only the local layer for one game while building,
or a one-seed replay of a failure the cloud found. The emulator suites sit out a 5s test
grace, not the real 20s (`VITE_TEST_GRACE_MS`, `src/shared/utils/presence.js`), wherever they run.

A red game is therefore played again by each push until it passes, and a push whose sweep was
still waiting when a newer one arrived can be dropped ("cancelled", one sweep of pushes at a
time) because the newer one's diff holds it. The looking back is `core/baseline.js`, which knows
the layers by their job names in `playtest.yml` and `playtest-sweep.yml`: rename them together.
`GITHUB_EVENT_NAME=push node playtest/ci.js --plan` prints what a push of HEAD would play.

Reading a run with no token (`gh` is not installed; logs and artifacts need auth, but a
public repo's runs, jobs and annotations do not). Each failing game/layer is one annotation
carrying its first failure and replay command:

```bash
node scripts/ci-wait.js Playtest               # waits if it is still going; run it in the background
node scripts/ci-wait.js Playtest --sha <full sha>
```

For a passing job's notices (the data-use table), read its annotations directly:

```bash
R=https://api.github.com/repos/CadenFarrell/AniArcade
curl -s "$R/actions/runs/<run id>/jobs" | node -e "for(const j of JSON.parse(require('fs').readFileSync(0)).jobs)console.log(j.name,j.check_run_url)"
curl -s "<check_run_url>/annotations"
```

The full report with screenshots is the run's `playtest-*` artifact, downloaded from the
run's page in a browser (ask Caden for it). GitHub also emails the pusher when a run fails.

Each run writes `playtest-report/` (gitignored): `summary.md`, `index.html`, screenshots,
and a replay command per failure. Read `summary.md`: `index.html` is the same text plus
images at ~160 KB, and `.claude/settings.json` denies reading it. Three things to know
before touching the bots:

- **One bot brain, every layer.** `core/snapshot.js` reads a screen into
  `{ heading, text, controls }` (it must stay self-contained — Playwright ships its source
  into the page), `core/driver.js` plays one shared screen (local), `core/table.js` plays
  one screen per device (online), and `strategies/<id>.js` say what to press. Strategies
  are screen-driven, so one file serves jsdom, Chrome and online. A new game needs one, or
  its playtest fails on purpose.
- **A seed is a replay.** The bot's choices, the game's `Math.random` and (locally) a fake
  clock all come from it, and every app module is re-evaluated per run — module state
  leaking between seeds once made AniRank deal different cards in a sweep than alone.
  Online runs replay the table, not the network timing.
- **"stuck", "no-progress" and "loop" usually mean the STRATEGY no longer matches a
  screen** — a renamed button, a new step. Replay with `--debug screens` and check
  whether the game offered a way forward before calling it a game bug. Crashes, console
  errors, `NaN`/`undefined` on screen and devices disagreeing on a result are the game.

**Online runs also count what they download** (`core/dataUse.js`, wrapped round the SDK's own
socket): bytes per device, split at the host's Start into lobby and game, and filed by part of
the room. `summary.md`'s "Data use" table has a line per game, and `ci.js` prints the same
table as a `notice` annotation, so read it with the curl lines above. It measures and never
fails a run. The bots' lists are short, so the lobby at real list sizes is
`smoke/dataUse.smoke.test.js`, a notice on the smoke job.

`playtest/fixtures/profiles.json` is cut from `seedProfiles.js` with pack stats filled in
(`npx -y vite-node@6 playtest/fixtures/build.js` regenerates it); AniTune runs against a canned
AnimeThemes (`fakes/`). The browser layer builds to `dist-playtest*` and serves on
4198/4199 (the next free pair when those are taken; `run.js` drops to `--workers 1` by
itself under 4 GB free RAM, and `vite.config.js` and `smoke/vitest.config.js` cap Vitest at 4
workers — the defaults, one per core, ran this 16 GB machine dry) —
never `dist`, never 5173.

**The local and online layers are split across processes** (`core/shard.js`): `run.js`
starts N vitest processes with `PLAYTEST_SHARD=i/N`, and each plays its slice of the
registry, balanced by each game's mean run length in the last report, or in the committed
`core/costs.json` where there is no report, which is every GitHub run (`node
scripts/playtest-costs.js` rewrites it when a game's length has changed a lot). N is `--shards N`, or
picked from the free RAM at the start (`SHARD_COST`/`RESERVE` in `run.js`); a single
`--game` is always one process, so a replay is unchanged. Output lines carry an `[i/N]`
prefix, a shard never rebuilds the summary (run.js does, once), and the online layer's
shards share one emulator — run.js re-enters itself under `emulators:exec` with
`--inside-emulator`. Each layer ends with a `■` line: wall time, the lowest free RAM seen,
and the biggest `heapMB` a run left behind (recorded per run in the report JSON), which are
the numbers to retune the costs by. Online seats are torn down with `disposeDevice`
(`smoke/harness.js`, `deleteApp`) once a run ends; only `goOffline`, which leaked every
seat's Firebase app and its copy of the app, is what a crash still does mid-run. Online runs
also play every timer that is on at its shortest length (`scenarioFor`): online time is real,
and the long clocks still run locally on the fake one.

**A seed that "hangs" for tens of minutes is usually the laptop asleep**, not the game: on
2026-11-04 every such stall matched a Modern Standby span in the System event log
(Kernel-Power 506/507), and standby also fails online seeds by dropping the emulator's
sockets. `run.js` now holds a keep-awake request (system + display, so the screen stays on)
for the length of a run, through a helper PowerShell that exits with it. `npm run
test:smoke` and bare `npx vitest` do not go through run.js and get no such request. Measured
the same day on a quiet machine: local 11m55s in one process, 6m01s in two; online ~36 min in
one, ~18½ in two.
