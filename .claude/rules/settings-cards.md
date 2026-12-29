---
paths:
  - "src/games/**/*Settings.jsx"
  - "src/games/**/*Setup*.jsx"
  - "src/games/**/*Lobby*.jsx"
  - "src/games/**/prefs.js"
  - "src/games/**/help.js"
  - "src/shared/components/SettingHelp.jsx"
  - "src/shared/components/MoreSettings.jsx"
  - "src/shared/hooks/useGamePrefs.js"
---

# Game settings and settings cards

## Prefs

Each game's options are one `DEFAULT_PREFS` literal in `games/<game>/prefs.js`, read through
`useGamePrefs.js` and stored in the one arcade-wide key `aniarcade_game_prefs`
(`{ [gameId]: {...} }`). **`DEFAULT_PREFS` is the schema:** `mergePrefs` drops unknown keys and
type-mismatched values against it.

- **`writePrefs` merges a partial**, and must: setup screens and lobbies are near-twins, not
  twins (AniFake's lobby has no talk mode), and replacing the slice would wipe options only one
  of them can reach.
- **A new key reaches existing players**, since `mergePrefs` fills missing keys from the
  defaults. A new option defaulted to "on" reaches everyone who never opens the card — decide
  that rather than discover it.

**One settings card per game, rendered by both screens** (`AniGuessSettings`, `AniFakeSettings`,
`AniRankSettings`, `AniTuneSettings`, `AniTagSettings`, `WavelengthSettings`, AniQuiz's
`QuizSettings`) — the hand-kept pairs had all drifted. A local- or online-only option is a prop
on the card (`local`, `online`), never a second copy. Changes report as one
`onChange(key, value)`, because the lobby's settings object IS what leaves the host's device.

**Adding an option:** the key in `prefs.js`; the control in the card; the key in BOTH screens'
settings objects, seeded from `prefs` (a key missing from the lobby's object never reaches
`startGame`); and — only if the *rules* act on it — a copy onto the round node in the room hook
with a `!== false`-style default in `normalizeGame`. An option that only picks a screen
(`talkMode`) or how a pool is drawn (`sharedOnly`, `fame`) stays out of round state. AniRank
keeps separate `useState`s, because an axis change resets `blind`. Anything derived from a pref
worth testing goes in a `.js` module (`prefs.js`, `fame.js`) with a pure `.test.js`.

**`showsOff` — "which shows are in play" — is in every list-dealing game's prefs** (all but
AniTag), drawn by `shared/components/ShowPicker.jsx` and applied by `shared/utils/showFilter.js`
(`withoutShows`). It is passed INTO each game's pool function as an option, never applied to
the players at a call site, so faces and answer/decoy indexes keep reading whole lists. Where a
non-host device deals (AniGuess, AniWave, AniFake's re-deal, AniChain, AniDraft, AniSketch) it
rides the room's settings or the game node, read back through `cleanShowsOff` (RTDB drops `[]`).
`showFilter.games.test.js` fails a game whose pool ignores it. **A game's "shared" setting
narrows the picker's list** (`onlyShows`, settled with Caden 2026-11-29): with it on, the card
runs its own pool with `sharedOnly: true` and hands over that pool's show keys (`showKeysOf`
for a show pool, `showsWithCharacters` for a character pool), so the list and its count hold
only shows that can come up; null when it is off. Each card derives this from its own pool,
never a shared rule, because "shared" means a different thing in each game. AniOut's "Shared
characters first" is a lean, not a filter, so it passes nothing.

**"Shared" reads three ways** (AniDraft, AniChain, AniName and AniDodge got theirs 2026-12-26, off by
default): the first two deal only characters on every list, and carry `sharedOnly` on the game;
the other two root prompts only in shows on every list, by folding `unsharedKeys` into the
`showsOff` that travels, so nothing else has to know.

**On screen the two are one Shows block** (Caden, 2026-11-30): the card hands its shared
switch to the picker as `shared={{ label, checked, onChange, help, more }}`, its own words,
and the picker draws it under the "Shows" heading and again at the top of the checklist. They
stay two settings underneath on purpose: a pick is a fixed list of shows, while "shared" is
worked out from whoever is seated (so it suits a new table untouched) and in the character
games is a rule about characters no show tick can say. AniRank's tier lists ignore the pick, so
there the switch stands alone as `SharedSwitch`; AniQuiz's pool select already sits directly
above its picker and is left as it is.

**A guest reads the same card** (`LobbySettings.jsx`; Caden, 2026-12-26): one `<fieldset
disabled>` around it, so a new option can never be left editable by mistake; and the
controls draw as WORDS there, because a greyed box still read as one to edit. **Every choice is
listed, the host's one ticked**, short ones in even columns under the name (Caden, 2026-12-29), so a guest on a call can say what they would
rather without the host reading the options out: `Select`, `Checkbox`, `NumberInput` (value and
range) and `Field` do it themselves, so build an option from those (`SettingOptions` for anything
else). A choice whose name does not explain itself has a `blurb` in the game's `prefs.js`: pass the
list as `<Select blurbs={OPTIONS}>` and mark the note under it `<SettingHelp forPick>`, which shows
the host the picked line and leaves a guest, who has all of them, without it twice. A card's own mode
buttons need `aria-pressed`: `LobbySettings.css` draws those flat and hides every other button. `LobbySettings.test.jsx` checks every card. `useReadOnly()` is
true inside: the footer, the Detail switch and `HostNote` leave, and `MoreSettings` becomes a
native `<details>`, since a button in there would be dead. A note counting something saved on this
device (own roles, boards, categories) must check it, or a guest reads their own count as the
host's. Editors everyone may use (AniOut's boards, AniTag's categories) stay outside it.

**A clock that can be off is one `ClockSetting`** (`shared/components/ClockSetting.jsx`): "Off, 30
seconds, 60 seconds…" over the two stored keys, never a tick box with a seconds box behind it, which
hid what it could be set to. AniTune keeps its tick box: its seconds still count when untimed.

**What a round is, said once each way** (Caden, 2026-12-29): a *game* is the whole thing, a *round* is
one deal through to its scoring, a *turn* is one player's go. Never "round" for a trip round the table
or for a whole game, nor "match"/"session" on screen. A length setting says what one is
(`MatchLengthSetting`'s `roundIs`, `LapsSetting`'s `label`).

## Setting notes, folds and the detail toggle

**A note has two tiers and `SettingHelp.jsx` is the only place either is styled:** the first
sentence (what it does) as `children`, the argument for it as `more`. Hand-placed paragraphs
had made cards three times taller in prose than controls, at three drifting weights. A picker
whose boxes carry their own hints (AniTag's two `OptionRow` pairs) takes a Detail-only note,
`more` with no children, which renders nothing until Detail is on; a line repeating the boxes
is what had made AniTag's card twice any other's height (Caden, 2026-12-06).

**Each card shows the two or three options tables actually change; the rest fold under "More
settings"** (`MoreSettings.jsx`, inside their own card; Caden, 2026-12-01, after setups took
seconds of scrolling on a phone). Up front is the length, the game's mode or clock, and a
one-device play style (talk mode, typed words); folded is everything else, **the Shows block
included** (the picker and the game's shared switch) wherever it is not the card's subject —
AniTune's "The song pool" and AniQuiz's "What clues are about" keep it showing, and
AniRank's tier lists show their lone `SharedSwitch`. A one-line count that explains the pool
(AniWave's "n cards to draw from") stays outside, so the number points at the fold. The host
note goes after the fold. **A warning never goes inside a fold** — a banner about a hidden
setting is a problem with no visible cause, so banners sit after it, and the setup screens'
own short-pool banners name a folded fix in words.

**The fold starts closed on every screen and is not remembered.** It used to be one arcade-wide
key, `aniarcade_more_settings`: opened once for one game, every setup screen opened with every
option showing. The stale key is never read. Folded controls are `hidden`, so a test opens the
fold first with `openMoreSettings(user)` (`shared/testing/arcade.jsx`, which opens only closed
folds), and a bot's `fixBlocked` returns `openFold(snap)` (`playtest/core/generic.js`, which
reads the toggle's `expanded` from the snapshot and presses only a shut one) when the control
it wants is not on screen.

**`DetailToggle` goes on every card with something to reveal, and only those** — a card of
truncated notes whose control is somewhere off-screen is a feature nobody finds. The preference
is its own key, `aniarcade_setting_detail` (it belongs to no game, so it cannot live in the
prefs map), off by default, and not in `PRESERVED_KEYS`.

**Both fail soft:** `useHelpDetail` returns `{ detail: false, setDetail: null }` outside a
provider and `DetailToggle` renders nothing there — these are leaf components in every setup
screen, the likeliest to land in a screen nobody wrapped. AniFake and AniRank keep their copy in
a `help.js` beside `prefs.js`; AniTune and AniGuess inline theirs.
