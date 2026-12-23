---
paths:
  - "src/index.css"
  - "src/shared/ui/**"
  - "src/shared/components/TopBar.jsx"
  - "src/shared/components/RoomShell.jsx"
  - "src/shared/context/topBarContext.js"
  - "src/shared/context/SoundProvider.jsx"
  - "src/shared/services/sound.js"
  - "src/shared/hooks/useSoundCue.js"
  - "src/hub/TitleScreen.jsx"
  - "src/hub/titleSeen.js"
  - "public/favicon.svg"
  - "public/art/**"
  - "public/sounds/**"
---

# Styling: textures, type, art, the shell and sound

The rules every screen keeps are in `.claude/rules/styling.md`.

**Print textures are static gradient-or-inline-SVG utilities** — `paper-grain`, `plus-grid`,
`halftone` (`--tone`, `--tone-size`), `speed-lines` (`--lines`), `hatch` (`--hatch`), `slash`
(`--slash`): no requests, nothing that moves, colour from the custom property with an ink
default. `btn-pop`'s press travels into the ink shadow; the "lit" leader and perfect-board
numerals are inked amber, the score colour. `tint-pop-*/15` is an accent tint laid on the
surface as one OPAQUE colour, for a selected card standing on the page: a plain `bg-pop-*/15`
is see-through and the print shows behind its text.

**`Backdrop` is the title screen's composition in each game's own print** (2026-12-22, settled
with Caden; it replaced a speed-line burst and screentone band that read as random shapes): a
public-domain woodblock multiplied over a sun disc in `accentVar(accent)`, with the game's kana
down the edge. It picks whose itself: a `game` prop, else the open game (`CoverGameContext`), else
the arcade's own. **Quiet by default; `bold` is for between rounds** and is passed by the shared
layouts (`ModePicker`, `SetupLayout`, `ResultsLayout`, `RoomSetup`, `PauseScreen`, `GameLoading`),
so no game screen passes it. `HubScreen` mounts a quiet one behind every game, so a screen that
draws none is not blank. Text standing on the page of a bold screen takes a paper backing
(`bg-canvas`, as `Screen`'s Back does). `gameArt.js` holds each print's crop (`focus`) and disc
(`sun`): aim the first at a face and keep the second off it.

**Type:** Oswald (display caps), Archivo (body), Dela Gothic One as `--font-kana` — decoration
only, always through `<Kana>` (aria-hidden, `lang="ja"`). The font file holds only the katakana
block + べ を 中 選, so every string comes from `shared/ui/kanaText.js` or a descriptor's `kana`,
and `kanaText.test.js` pins them against the cut (a missing glyph falls back mid-word). It is
`kanaText.js`, not `kana.js`: beside `Kana.jsx` on a case-insensitive filesystem Vite resolved
`./Kana` to the `.js` and every `<Kana>` crashed. `font-synthesis-weight: none` on `body`
stops faux-bold kana.

**Art is public-domain ukiyo-e, never generated** — Met Open Access prints, greyscale WebP. The
arcade's three are in `public/art/`, recorded (source, licence, processing) in
`shared/ui/credits.js`, which feeds the Credits dialog and the title's credit line. The sixteen
games' are in `public/art/games/<id>-vN.webp`, recorded in `gameArtCredits.js` (apart, so the
hub's startup bundle carries only `gameArt.js`), served immutable (a changed file needs a new
`-vN`) and never precached. `credits.test.js` and `gameArt.test.js` check each exists and is CC0,
and that every registered game has one. The hub tiles are the player's own portraits instead (`src/hub/CLAUDE.md`). **The red
is never in a file:** a CSS sun disc sits behind and the print is `mix-blend-multiply`'d over
it. Every shipped asset is CC0 or OFL; anything else needs a decision, not just an entry.
`public/favicon.svg` is hand-synced to `--color-pop-pink`/`--color-ink`/`--color-paper`, since
a `public/` file cannot see the theme.

**The shell:**

- `TopBar.jsx` is mounted once by `HubScreen`. What a GAME owns arrives through two portal
  slots (`topBarContext.js`): `HubButton` left, `RoomShell`'s code + Leave right — minus the
  code in the lobby, whose banner draws the big `RoomCode` (`codeInPage`), so no screen shows
  it twice. With no bar (a game mounted alone in a test) both place themselves. `Screen`'s
  `pt-20` clears the bar's `h-14`.
- `RoomShell.jsx` is the one shell every `OnlineGame.jsx` wraps itself in (the seven
  hand-copied ones had drifted).
- `TitleScreen.jsx` shows once per browser session (`titleSeen.js`, sessionStorage, so a
  refresh mid-game skips it); PRESS START is also the gesture the sound engine needs.
  `renderArcade` marks it seen unless passed `{ showTitle: true }`.

**Sound engine** (`services/sound.js`, Web Audio): bytes prefetched at idle, the context made
inside the first gesture, every failure silence. `playCue` (what `useSoundCue` uses) never
creates the context — one made outside a gesture starts suspended, so a cue on a fresh tab is
silent until the first tap. `useCountdownCue` is the last-five-seconds tick and `timeup`, in
`TimerBar` and AniGuess's clock. `SoundProvider` holds mute (`aniarcade_sound_muted`, not in
`PRESERVED_KEYS`). Files are Kenney CC0 as MP3 (Safari's Vorbis is not worth betting on);
`sound.test.js` checks every name has its file.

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
changed file ships under a new `-vN` name (`credits.test.js` pins the pattern). The speaker
mutes the music too (`onMuteChange`); `MusicButton` in `TopBar` is the music's own switch and
volume, a panel under the button, never a Modal (the bar's blur traps `fixed`).
