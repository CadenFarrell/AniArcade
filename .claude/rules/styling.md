---
paths:
  - "src/**/*.jsx"
  - "src/**/*.css"
---

# Styling: what every screen keeps

The look is an anime site at night (settled with Caden 2026-12-23, replacing a paper-and-ink manga
page, commit `756c157`): near-black canvas `#0b0b14`, full-colour art from the player's OWN list, a
pink-to-violet primary, soft round panels with a hairline edge. Call sites name token ROLES
(`@theme` in `src/index.css`), never values, which is how the canvas has changed three times
without editing ~500 call sites. Textures, type, art, the shell and the sound engine:
`.claude/rules/styling-assets.md`.

**Each accent is TWO values under one name.** On a dark page no colour is both readable text and a
fill under white text, so `bg-pop-x` reads `--color-pop-x` (dark enough for `text-paper`) and
`text-pop-x` reads `--text-color-pop-x` (bright enough on `surface-2`): Tailwind looks up
`--text-color-*`, `--border-color-*`, `--fill-*` and `--stroke-*` before `--color-*`. A new accent
needs both, each ≥ 4.5:1 for its job. `ink` splits the same way: `bg-ink` is the violet "selected"
fill, `border-ink` a faint light hairline, `text-ink`/`fill-ink`/`stroke-ink` near-black.

- `text-ink` is right only on a WHITE fill (AniWave's dial label). A /45 tint of an accent is a
  dark panel here and takes `text-paper` (`anirank/utils/tierTone.js`).
- `pink` and `red` are close, so a right/wrong is never colour alone: rows use
  `shared/ui/Mark.jsx` (✓/✗ with its word), a landing uses `ResultImpact`. Boards and panels are
  never a game's red (AniQuiz's crimson board read as a board of mistakes).
- `Button`'s `primary` is the one gradient (`bg-primary`) and there is one obvious press on a
  screen; `secondary` is the quiet block beside it.
- **No all-caps and no letter-spacing on UI text** (`tracking-widest` on a room code is the
  exception): Outfit is drawn for sentence case.
- Panels are `rounded-pop`, small boxes `rounded-pop-sm`, chips `rounded-md`. A box whose picture
  reaches its corner needs `overflow-hidden`; one with a badge hanging outside it must not have it.

**No dots between facts** ("4 players · 3 rounds"): Caden finds them hard to read (2026-12-29). Write it as
words ("4 players, 3 rounds"), a colon or brackets, and give a long run of items a real list.

**Neutral colour is a role, never an opacity:** never `white/N`, `black/N` or `text-white` —
a literal stays white whatever the canvas. Text has FOUR levels, a ceiling: 4.5:1 on
`surface-2` floors the ramp at 0.62 alpha (`fg-faint` folded into `fg-subtle` because both
needed the same alpha). Three roles sit below the floor on purpose and must not collapse into
`fg-subtle`: `fg-icon` (glyph buttons, 3:1), `fg-disabled` (WCAG-exempt), `fg-ghost`
(`aria-hidden` markers). A missing shade is a missing role, not an opacity. Scrims stay dark;
text on a scrim is `text-paper`.

**No emoji on screen — `shared/ui/icons.js` is the one icon set** (OS emoji paint in their own
glossy colours and look pasted in). An icon stays only where it says what the words do not:
yes/no, a row's status, lives, crown, mask, icon-only buttons. `<Icon name>` sizes to its
text, is the one place `currentColor` is allowed, and is decorative unless given `label`.
Places are `<PlaceMark>`, lives AniTune's `Lives`; `Banner` draws its own tone mark, so nothing prefixes a ⚠️.
`icons.test.js` fails on an unknown name or an emoji on a rendered line; the playtest
strategies find buttons by label, so a label change needs a strategy change.

**`field-lit` goes ALONGSIDE `focus-pop`, never instead** — the focus ring is what a
forced-colours user gets. It fires on `:focus`, not `:focus-visible`, so pointer users see it
too, and `NumberInput` applies it only while the value is valid (or it repaints the red error
border).

**Long popups are all `shared/components/Sheet.jsx`** (Caden, 2027-01-01): How to play, Settings, Privacy,
Credits and Feedback share one size, boxed cards in two columns (one on a phone), and a closing button that
stays in view while the middle scrolls. A new one uses it too, with `SheetList` for lines and `SheetCard` for
controls. Short questions stay `ConfirmDialog`.

**Motion is from-state only**, so reduced motion leaves the finished picture: `screen-in` on
`Screen` (clip-path and opacity, NEVER `transform` — a transformed ancestor becomes the
containing block for `fixed` descendants and a modal jumps); the hub's change of scene (timers in
`hub/useWipe.js`, since jsdom never fires `animationend`; a press during a wipe is ignored, so
tests wait for `[data-wipe]` to clear); `attract-blink`. A component's own `.css` file holds its motion
inside `@media (prefers-reduced-motion: no-preference)`. The gear's Animations switch is `[data-still]`, which stops
every animation and transition at once, so motion that ENDS hidden must also be skipped in JS (`prefersStill`).
Its Text size multiplies the root font size: another reason a size in px is wrong.

**A game's name is a neon sign** (`ui/GameSign.css` with `signStyle(accent)`; Caden, 2026-12-31): the cover, setup,
lobby and results banners and the pause screen. They were flat blocks of the game's ink. Only the menu's tiles keep those.

**A press target must not move out from under the pointer.** `btn-pop` lifts 2px on hover, so with
the pointer on its bottom edge a button lifted away, dropped back and flickered (93 enters in 3s).
Its hover `::after` reaches 5px past both edges to stop that; an `overflow-hidden` button clips
it, so those do not lift at all. Anything else that moves on hover needs the same care.

**The page scales with the screen, so sizes are rem** (2026-12-31). `index.css` raises the root font
size on upright tablets and big monitors, and text, art, buttons and columns grow together; a size
in px stays small there, so write `text-[0.625rem]`, never `text-[10px]`. Breakpoints do not move
with it. Check a layout at 412x839, 820x1180, 1180x820, 1440x900 and 1920x1080. From `lg` up,
results screens run in two columns (`card-columns`) and a round too tall for one uses
`RoundSplit` inside `<Screen width="split">`, with its `StartBar` at the same width.

**Viewport heights are `dvh`**, never `vh` or `min-h-screen` (mobile `vh` excludes the
retracting URL bar, so the screen jumps on first scroll). Modals blur what is behind them and
take a deeper shadow.

**Sounds come in two kinds.** A moment that IS a press plays through the button
(`sound="correct"`, or `sound={null}` plus `playSound` in the handler when the result is only known
there). A moment that ARRIVES — a network verdict, a reveal, a turn, a clock — goes through
`useSoundCue(name, key)`, once per new key, so re-renders and StrictMode never replay it.
Online each phone sounds its OWN result (`correct`/`wrong`; anyone else's is `reveal`) and
shared moments sound everywhere; locally the table's result plays. `Button` defaults to
`'tap'` (`null` for none), `GhostButton`/`HubButton` play `back`, `Modal` plays `open`.
