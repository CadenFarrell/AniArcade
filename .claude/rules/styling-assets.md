---
paths:
  - "src/index.css"
  - "src/shared/ui/**"
  - "src/shared/components/TopBar.jsx"
  - "src/shared/components/SettingsButton.jsx"
  - "src/shared/components/SettingsPanel.jsx"
  - "src/shared/services/settings.js"
  - "src/shared/components/RoomShell.jsx"
  - "src/shared/context/topBarContext.js"
  - "src/shared/context/SoundProvider.jsx"
  - "src/shared/services/sound.js"
  - "src/shared/services/moreSounds.js"
  - "src/shared/services/moments.js"
  - "src/shared/hooks/useSoundCue.js"
  - "src/hub/TitleScreen.jsx"
  - "src/hub/titleSeen.js"
  - "public/icons/**"
  - "public/art/**"
  - "public/sounds/**"
---

# Styling: textures, type, art, the shell and sound

The rules every screen keeps are in `.claude/rules/styling.md`.

**Textures are static gradient-or-inline-SVG utilities** — `glow` (`--glow`: light in an empty
panel or behind a page), `plus-grid`, `halftone` (`--tone`, `--tone-size`), `speed-lines`
(`--lines`: a landing or a wager, never a background), `hatch` (`--hatch`), `slash` (`--slash`, the
rounded stroke under a word): no requests, nothing that moves, colour from the custom property.
`tint-pop-*/15` is an accent tint laid on the surface as one OPAQUE colour, for a selected card
standing on the page: a plain `bg-pop-*/15` is see-through and the covers show behind its text.

**The art behind every screen is a wall of covers from the main profile's own list**
(`shared/ui/PosterWall.jsx`; `shared/utils/posterWall.js` picks, `posterContext.js` hands the pool
down from `HubScreen`). Settled with Caden: the player's own list, never stock banners, so nothing
of a studio's ships with the app and each arcade looks like its owner's. **With no list, popular
shows stand in** (2026-12-23: the prints made a first visit look like a different site):
`hub/popularArt.js`, links to AniList's images, loaded on demand by `usePopularArt.js`, in the wall
and on the tiles. A wall is seeded by the
game's id and `HubScreen`'s draw number: the same wall from a game's cover to its results, a
different one next door, and a fresh one on every opening of the arcade and return to the menu
(with the tiles' faces, inside the wipe), never mid-game. It loads at most `WALL_POSTERS`
pictures, and drops one that fails. With nothing to hang (no signal, every
picture failed) the arcade's own Met print stands in: black ink multiplied over `bg-primary`.

**`Backdrop` is that wall in the game's colour.** It picks whose itself: a `game` prop, else the
open game (`CoverGameContext`), else the arcade. **Quiet by default; `bold` is for between
rounds**, passed by the shared layouts (`ModePicker`, `SetupLayout`, `ResultsLayout`, `RoomSetup`,
`PauseScreen`, `GameLoading`), so no game screen passes it. Quiet is BLURRED as well as dim, and
that is a game rule: a sharp wall of covers behind "name the anime" is a list of answers. Its
opacity (0.22) was measured on every game's round, phone and desktop, with all text ≥ 4.5:1.
`HubScreen` mounts a quiet one behind every game, so a screen that draws none is not blank. Text
standing on the page of a bold screen takes a `rounded-md bg-canvas` chip, as `Screen`'s Back does.

**Type:** Outfit (one variable file for display and body, latin and latin-ext), Dela Gothic One as
`--font-kana` — decoration only, always through `<Kana>` (aria-hidden, `lang="ja"`). The kana file
holds only the katakana block + べ を 中 選, so every string comes from `shared/ui/kanaText.js` or a
descriptor's `kana`, and `kanaText.test.js` pins them against the cut (a missing glyph falls back
mid-word). It is `kanaText.js`, not `kana.js`: beside `Kana.jsx` on a case-insensitive filesystem
Vite resolved `./Kana` to the `.js` and every `<Kana>` crashed. `font-synthesis-weight: none` on
`body` stops faux-bold kana. Outfit has no arrows (← →): those fall back to the system font.

**Shipped art is CC0 and drawn by people, never generated and never a studio's** — besides the logo, three Met Open
Access prints in `public/art/`, greyscale WebP, recorded (source, licence, processing) in
`shared/ui/credits.js`, which feeds the Credits dialog and the title's credit line.
`credits.test.js` checks each exists and is CC0. The colour is never in a file. Every shipped asset
is CC0 or OFL. CC BY is allowed too (Caden, 2026-12-31) once the dialog shows its artist, title, links and
"edited", which it and the test cannot do yet; anything else needs a decision, not just an entry. Finding and
editing art: `/find-art`. The logo is a
human-drawn CC0 character, cut into `public/icons/` as `LOGO` in `credits.js` records. `index.html`/manifest theme colours are hand-synced to the tokens, since a `public/` file
cannot see the theme; `og-logo.jpg`, the link preview, shows eight real menu tiles: the one shipped file with
studio art, chosen by Caden (2026-12-26) so a link looks like the site, and to go before any
monetizing. A new image needs a new file name, because chat apps cache by address.

**The shell:**

- `TopBar.jsx` is mounted once by `HubScreen`. What a GAME owns arrives through two portal
  slots (`topBarContext.js`): `HubButton` left, `RoomShell`'s code + Leave right — minus the
  code in the lobby, whose banner draws the big `RoomCode` (`codeInPage`), so no screen shows
  it twice. With no bar (a game mounted alone in a test) both place themselves. `Screen`'s
  `pt-20` clears the bar's `h-14`.
- `RoomShell.jsx` is the one shell every `OnlineGame.jsx` wraps itself in (the seven
  hand-copied ones had drifted).
- `TitleScreen.jsx` shows in a new tab and after 30 minutes without a touch (`titleSeen.js`, so a
  refresh mid-game skips it); PRESS START is also the gesture the sound engine needs.
  `renderArcade` marks it seen unless passed `{ showTitle: true }`.

**Sound engine** (`services/sound.js`, Web Audio): bytes prefetched at idle, the context made
inside the first gesture, every failure silence. `playCue` (what `useSoundCue` uses) never
creates the context — one made outside a gesture starts suspended, so a cue on a fresh tab is
silent until the first tap. `useCountdownCue` is the last-five-seconds tick and `timeup`, in
`TimerBar` and AniGuess's clock. `SoundProvider` holds mute (`aniarcade_sound_muted`, not in
`PRESERVED_KEYS`). Files are CC0 as MP3 (Safari's Vorbis is not worth betting on), most of them Kenney's;
`sound.test.js` checks every name has its file. **`sound.js` names only the hub's clicks**: every other
sound and its volume is in `moreSounds.js`, added at idle, because `sound.js` is in the startup bundle.
A new sound goes there. So do credits: `prints.js` is the part of `credits.js` the startup draws.

**The animations' sounds** (each picked by Caden by ear, 2027-01-01) go with something moving, so none
plays where reduced motion keeps it still, and nothing ever waits for one:

- `win` as the winner takes over the screen, on final results only. The `unlock` chime waits for both to end
  (`jingleLeft`, `services/moments.js`); the unlock CARD does not.
- `ready` and `go` with `callMatch`. `flip` as the pass-the-device card turns, but not under that call.
- `ding` for a newcomer in the lobby (`Lobby.jsx`) and for somebody coming back, there or mid-game
  (`RoomShell.jsx`, with its banner), never whoever was there. You hear it once for yourself, as your own join goes
  through (`RoomSetup.jsx`): not for making a room or refreshing into one, and not before the page's first tap.
- `lights`, `whoosh`, `home`, `hum`, `blip`, `hop`, `tada`: the hub's (`src/hub/CLAUDE.md`).
- **Silent on a screen you came back to.** `ResumePrompt` and `RoomShell` call `arrive()` just before it
  mounts; `Handoff` and `Celebrate` ask `isArriving()`. A new sound that plays on mount must ask too.

**Background music** (`services/musicState.js` + `services/music.js`, settled with Caden
2026-11-29): CC0 lofi in `public/music/` (credited in `credits.js`'s `MUSIC`), on by default,
full on menus, setup and results, `DUCKED` under a round, silent while an AniTune clip sounds.
`musicState.js` is the small eager store (prefs under `aniarcade_music`, a `useCalmScreen` mount
count from `ModePicker`/`SetupLayout`/`ResultsLayout`/`RoomSetup`, `setGameOpen` from
`HubScreen`, `holdMusic`/`releaseMusic` from `usePrimedAudio`); the engine is imported on the
first pointerdown/key (`installMusic` in `main.jsx`), so the hub bundle carries none of it and
nothing loads before a gesture. One `<audio>` routed through a gain node on sound.js's context,
because iOS ignores `audio.volume`. **Streamed, never precached** (`precache.js` skips `music/`),
and served immutable for a year (`firebase.json`), so a phone downloads a track once: a
changed file ships under a new `-vN` name (`credits.test.js` pins the pattern). The gear's
"Sound" mutes the music too (`onMuteChange`), and "Music" is its own switch and volume.

**Settings: one gear in `TopBar`** (`SettingsButton.jsx`, Caden 2027-01-01), on every screen, in place of a
speaker and a music note. It opens a `Sheet.jsx` window drawn on the body (inside the bar its blur would trap
`fixed`), a chunk of its own (`SettingsPanel.jsx`). `services/settings.js` is the store (`aniarcade_settings`): per device,
never in the Google save, and kept by a crash reset so nobody is shown online who chose not to be. Mute, music
and character names keep their own keys. What each does:

- **Sound effects volume** is a multiplier in `playSound`; **AniTune song volume** sets the clip element's own
  `volume`, so it is left out on iPhones, which ignore that. Both are squared, and full is the mixed level.
  "Sound" has never silenced AniTune's songs, and the panel says so.
- **Animations** is `reducedMotion()` in `utils/motion.js` for code and `[data-still]` in `index.css` for the
  stylesheets. Never ask `matchMedia` for reduced motion directly.
- **Text size** is `--text-size`, multiplied into every root font size (`styling.md`).
- **Buzz on my turn** goes with the `turn` cue (`useSoundCue`, `useHeldCue`), muted or not.
- **Appear offline** is `friends.md`'s. **Character names and the reset are on the menu only.**

A new setting needs its default in `DEFAULT_SETTINGS`, a line in `normalizeSettings`, and a control.
