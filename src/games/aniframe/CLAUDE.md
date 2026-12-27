# AniFrame — design notes

Loaded when Claude works on files in this folder. The cross-game architecture these notes
build on (rules.js, online rooms, presence, settings, profiles, styling) is in the root
`CLAUDE.md`.

## The game

`games/aniframe/` (id `aniframe`) shows one frame from a random episode of a show, and players
name the show. The frame opens as a tight crop and zooms out in four steps over the answer
window, until the whole shot shows. It was Caden's idea 3 of eight (2026-12-08; the rest are in
`GAME_IDEAS.md`), and the spec round settled these:
- the zoom-out reveal;
- AniTune's three modes;
- a pool setting that defaults to the table's lists;
- typed answers.

**The round is AniTune's, shared rather than copied.** Race, Everyone guesses and Last one
standing, the one-device styles, scoring, lives, the title matcher and the room all live in
`src/shared/showGuess/` (`rules.js`, `useShowGuessRound.js`, `useShowGuessRoom.js`, the round
screens). `rules.js` here re-exports them beside what is AniFrame's own: the zoom and
`frameAwards`. AniTune's notes (`src/games/anitune/CLAUDE.md`) explain the round, its clock and
its grading, and hold for this game unchanged. **A change in `shared/showGuess/` changes both
games**: run both games' tests, playtests and smoke tests. What a screen calls the prompt is a
`words` prop (`words.js`), and the reveal's lines under the title are `FrameDetails`.

## The zoom (`rules.js`)

`ZOOM_STEPS` holds four scales (4×, 2.5×, 1.6×, 1×), starting at 0%, 30%, 55% and 80% of the window.

**The steps are the speed bonus made visible, not a second scoring rule.** Scoring is
AniTune's: 1 point plus up to 1 for speed, ×2 on the last frame. An earlier answer already pays
more; the crop shows the table what "earlier" was worth.

- **Steps, not a smooth zoom.** A picture that is always moving is a picture nobody can study,
  and a step is a moment the table notices ("it's wider now").
- **`windowFraction(state, now)` reads the window off the rules' own fields**
  (`windowStartAt`, `windowMs`, `deadlineAt`), and is in the shared rules, since AniTune places a
  late phone in the song by it. So the crop a player sees and the speed they are
  scored on are one clock, and online every device derives the same step.
- **A race buzz freezes the zoom** (`pausedRemainingMs`), the same way it pauses everyone's
  clock. Otherwise a buzz would show the rest of the table more of the frame.
- **The crop is a CSS `scale` about a focal point** (`cropFor`: transform-origin, so the point
  stays put and the widening reads as the camera pulling back). The point is drawn at the deal,
  from the middle 60% of the frame, and stored on the question, so every device and a resumed
  game crop the same spot. The scale is on the `<img>` inside an `overflow-hidden` box, never
  on `Screen`.
- **Always timed.** The window drives the zoom, so there is no untimed setting. The shared
  rules default `timed` to OFF, so both callers pass `timed: true`: local in
  `LocalGame.jsx`, online in the lobby's `startGame`.

Pass the device: each player's window opens when the device reaches them (`beginEntry`), and the
frame stays covered between hands, so everyone meets it at its tightest crop. In "Say it out
loud" nobody is timed: the frame widens on a clock of its own from the moment it loads.

## The frames: the stills pack

The frames are Kitsu's episode thumbnails (400×225 up to 1080p), and where it has fewer than four
for a season, AniList's `streamingEpisodes[].thumbnail` (640×360, Crunchyroll's CDN). **AniList alone
cannot do seasons:** it hands most shows' season-one list to every season, so it gave 14 shows of 438
a later one (2026-12-26). So an AniList frame counts once, and carries a season only where the show
has no other. `generateStills.js`
(`npm run generate:stills`) walks the same catalog and franchise grouping as the fact pack. It
writes `public/stills/` (shape in `shared/utils/stillsFormat.js`):
- `index.json`, the manifest, fetched no-store;
- `vN/index.json`, every show with its titles, year, popularity and cover;
- `vN/<anilistId>.json`, one per show: up to 12 frames a season, 60 a show, each with its
  season where that is known.

`shared/services/stillsPack.js` loads the index and only the shows dealt. Failures resolve to
nothing and are forgotten, so the next try retries.

- **Every season is dealt** (Caden, 2026-12-26; there was a first-season-only switch). What is
  left of the spoiler guard: never a season's last two episodes, when it has six or more.
- **AniList has no season numbers.** `shared/utils/seasonNumber.js` works them out from titles
  and air dates, and gives null rather than a guess (OVAs, any show with a run over 60
  episodes). The generator prints the numbers of every show with several seasons: read them
  after a run and correct them in `stillsSeasons.js`.
- **A third-party host in local play**, approved with the plan. It is the third exception in
  the root `CLAUDE.md` "Network", after AniTune's songs and the list refresh. Each frame is a
  plain `<img referrerPolicy="no-referrer">`, never a `fetch`, so the hub test's `fetch` stub
  never sees one. The privacy note and the credits name both sites.
- The service worker skips `stills/` (`precache.js`): only this game reads the pack, and its
  images are another site's, so it never plays offline.
- The generator HEAD-checks every Kitsu frame (dropping any over 500 KB: some are 2 MB) and one at
  each end of an AniList season, and drops dead links.
  Regenerating refreshes them; a frame that died since still shows the "didn't load" panel
  with a way past it.

## The deal (`deal.js`, `services/dealFrames.js`)

- **"Our lists"** is AniTune's pool exactly (`eligibleEntries`: shared only, popularity, years,
  the shows left out), joined to the pack by `franchiseTitleKey` through its aliases. The answer
  is the player's own list title, with the pack's other title as the alternate the matcher
  accepts.
- **"Any popular show"** is the whole pack, filtered by the same popularity and year dials. The
  show picker is hidden there, since it picks from the lists. Owners are still named, so a
  show that happens to be on someone's list still gets an award line.
- **One frame per show per game.** The order is shuffled, with shows dealt lately after all the
  rest, longest ago first. Not `preferFresh`, which drops its memory once too few fresh shows
  are left: friends share few shows, so that was every second game. A show whose file fails is
  replaced by the next in the order.
- **No frame repeats until a show has run out of them** (`pickStill`): the last 200 shown are
  remembered beside the shows, under `aniframe:frames`, by image path. Only the dealing device
  remembers, so a new host can repeat one.
- **The guess box suggests the whole pack and every list title** (`suggestionPool`), never only
  the dealt answers, which would make it a ten-way multiple choice. Online, every device loads
  the index itself, so none of it rides the room.

## The season (`seasonMode`)

"Show only" (the default), "Bonus for the season" (+0.5, a wrong one costs nothing) or "Season
required" (a wrong one is a wrong answer: locked out, or a life). Settled with Caden 2026-12-26.

- Graded in one place, `gradeGuess` in `shared/showGuess/rules.js`. AniTune never sets the mode.
- **A frame with no known season is graded on the show alone**, and with the setting on the deal
  prefers numbered frames. The buttons still show for it, or their absence would be a clue; they
  are the same six ("6+" is the rest) for every show.
- Out loud, the table checks it: "Show and season" / "Just the show" / "Wrong" for a shout, a
  second row of ticks for everyone-guesses.

## Online

`hooks/useAniFrameRoom.js` is the shared room with this game's key and deal. **The round,
answers included, sits in `state/`**: every phone must load the same image URL. That is
AniTune's stated concession, made for the same reason.

The frame's sync in `OnlineGame.jsx`, which replaced AniTune's clip sync:
1. Each phone loads the frame, covered, and reports ready: on load, on error, or after
   `READY_TIMEOUT_MS` (8s). One dead connection must not hold the frame back from everyone.
2. Once the active roster is ready, one phone stamps the shared start `COUNTDOWN_MS` ahead.
   The field keeps AniTune's name, `clipStartAt`.
3. At that instant, every phone uncovers the frame and the window opens. The step comes from
   the room's server-corrected clock.

A phone whose frame failed still plays: the room's clock offers it "Nobody got it" along with
everyone else.

## Fitting the screen

(2026-12-10.) At full width a 1280×800 laptop pushed "Someone got it" under the fold, and a
Pixel 7 (412×839) pushed the out-loud check's "Done" under it.

- **From md up the controls sit beside the frame** (`FrameLayout`, a 20rem column, in a `lg`
  `Screen`): the clock, the mode's buttons, the check and the reveal. So nothing scrolls, and
  the frame keeps ~550px on a 1280px window instead of shrinking under its controls. Caden
  picked this over a smaller stacked frame.
- **The panel is capped by the viewport's height** (`FrameView`'s `fit`), by what surrounds
  it in that phase:

  | `fit` | phone | md and up |
  | --- | --- | --- |
  | `live` | 33rem | 22rem |
  | `check` ("Who got it?") | 44rem | 22rem |
  | `reveal` | uncapped | 22rem |

  A phone keeps full width while guessing. Its reveal still scrolls with four players, which
  is the payoff picture, past the clock.

Retune `--frame-chrome` if what sits above or below the frame changes.

## Screens and words

The headings, buttons and box are the shared ones, and the bots and tests press them:
- "Buzz <name>", "<name> said it first", "Lock in"
- the "Which anime is this?" box
- "Show the answer", "Done"
- "Next frame →", "See results →", "Final Scores"

The recap card is "The N frames". The accent is the decorative `--color-pop-rust` (index.css),
picked as the hue furthest in CIELAB from the fourteen before it that still meets both contrast
ratios.
