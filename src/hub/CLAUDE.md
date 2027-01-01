# Hub — tile layout and art

Loaded when Claude works on files in this folder. Moved here from the root `CLAUDE.md`,
which still holds the cross-game architecture these notes build on (rules.js, online rooms,
presence, settings, profiles, styling).

## The board

**The menu is a board rather than a list, and how many go across is worked out from the
roster.** `boardLayout.js`'s `boardColumns(n)` gives each width a RANGE of column counts its
tiles can live with — 2 on a phone, 3–4 at `sm`, 4–5 at `md`, 5–6 at `lg`, 6–7 at `xl` (tiles
roughly 130–185px at each tier's narrowest viewport) — and picks the count whose last row holds
the most tiles, more columns on a tie. A fixed 2/4/6 ladder came first, and at 13 games it left
one game alone on its last row at every width; 13 now lays out 7+6 on a desktop and 5+5+3 on a
laptop or tablet. A phone is only ever 2 across (3 is ~105px tiles), so an odd roster leaves one
tile there, centred. `boardLayout.test.js` fails the registry if a tablet or wider would ever
leave a lone tile, so a new game that does gets a decision rather than a stray tile. This is the
app's only use of `xl:` and nearly its only `md:` (AniSketch's pad has one). A monitor gets bigger tiles
from the page's own scaling (`index.css`), not more columns.

**The board is flex, not grid, because a short last row is centred**, which a grid cannot do.
`HubScreen` puts the per-tier counts in `--cols-*` custom properties, picks the live one with
breakpoint classes, and sizes each tile an exact fraction of the board less 0.1px (so rounding
can never wrap a full row early). The size cap — 11.5rem a tile — is on the BOARD's max-width,
never the tile: a capped tile lets a whole extra one fit on a row and undoes the count. The hub's
Screen is `width="xl"`: `max-w-5xl`, then `max-w-6xl` from `xl` — at 5xl seven across made
the widest screens' tiles the smallest (132px against ~151). The top bar's row follows the same
two widths so its brand stays over the hero's edge.

Capping at 11.5rem also keeps each portrait sharp: AniList's "large" character image is
230×345, and a much wider tile would start to blur it.

**The panel is square, not 4:3, because the art is portraits.** AniList's character images
are 2:3, so a 4:3 panel could only show a slice of face cut off at the chin — players read it
as "too zoomed in". Square shows the top two thirds of the portrait (head and shoulders),
framed at `object-[50%_15%]` so hair is not clipped, and the board still ends well above a
1280×860 laptop's fold.

**A tile is a picture of a character from YOUR list, captioned, over a title bar in the game's own
colour.** `tileCharacters.js` draws a different character per tile from the main profile's
imported list each time the menu opens — and again when the main profile changes — so every
player's board is their own and no two visits match. Portraits are in full colour (they were
greyscale until the 2026-12-23 restyle, when the page stopped being a manga page).

**Telling seven tiles apart is the title bar's job, and it took two things.** Every title
starts "Ani" and every panel is a face, so with only a thin colour stripe (which the
caption box then grew over) players could not tell the games apart at a glance. Now the
whole body under the picture is a **solid block of the game's ink with paper type** — the
accent contract's fill-plus-paper pairing). And **the title is split** (`shared/utils/splitTitle.js`, shared since the cover, results and setup screens draw it too): a
small "Ani" over the word that differs, set large — Guess, Tune, Rank. The split is
drawn `aria-hidden` with the whole title in an `sr-only` span beside it, so the button is
still named "AniGuess", not "Ani Guess". `splitTitle.test.js` pins that every registered game's
big word is distinct, because the split is worth nothing if two games share one. A game not
yet available keeps a plain surface bar, so colour still means "ready to play". One known
weak pair: AniGuess (pink) and AniQuiz (red) are close; the big word carries
that one.

**The caption is a small dark box, and it deliberately reads quieter than the title**: the
character's name over the show's title in small type. **It hangs
across the panel's bottom edge, half on the picture and half on the title bar,** because
anywhere inside the panel it covered somebody's face — close-up portraits put the chin at the
bottom third. Names wrap and never truncate: the box's foot is pinned
`translate-y-[1.125rem]` into the bar, so a long one grows it upward over the picture's lower
part rather than down into the title. **Every box on the board is the same size** — full tile width, and as
tall as the tallest one needs (`useUniformCaptions.js`: the board measures each box's
natural text height after layout, writes the maximum to `--caption-h`, and re-measures on
resize and once fonts load; boxes in separate grid cells can share no height in CSS). Seven
boxes at seven heights read as clutter. It steps aside while the hover blurb
is up, and is a sibling of the panel (the panel clips with `overflow-hidden`). Since it pushes
into the bar, the bar takes `pt-6` whenever ANY tile on the board has a character
(`captioned`, a board-level answer), so a small list cannot leave one row's titles at two
heights.

Two corner marks were removed for doing nothing: a vermilion hanko seal with one kanji per
game (too small to read at tile size; its seven glyphs left the kana font cut with it) and a
01–07 panel number (decoration that only restated menu order).

**The draw lives in state, never in render.** `HubScreen` holds the board in `useState`
and redraws on exactly two events: returning to the menu (inside `backToMenu`'s wipe, so the
new faces arrive behind the slab) and the main profile object changing, caught with React's
adjust-state-while-rendering check rather than an effect, so a new profile paints with its
own board in the same frame. Deriving it in render would reshuffle every face on a hover.

**Eligibility and identity are the draw's whole job, and both are tested.** Only characters
with an `imageUrl` count — characters hand-entered in ListManager's old form have none — and one person
stands on one tile at most, distinct by `characterNameKey` because the same character is
listed under several seasons with different ids. A list too small to fill the board fills
what it can in board order; **every other tile is a bare lit panel** — never a
stand-in picture and never a repeated face (that was a decision: fallback art made a small list
look like somebody else's). With NO faces of their own a visitor gets popular shows' on every tile
(`usePopularArt.js`, 2026-12-23): bare tiles made a first visit look unfinished. A portrait whose URL fails falls back to the bare panel too, remembered by URL so
the next draw's character gets its own chance.

Four things were replaced on the way here: a full block of accent per game (a paint chart,
not a manga page); drawn ink silhouettes in `gameIcons.js` (icon-pack art); public-domain
ukiyo-e crops (right for the page, but not *anime*); and *Pepper&Carrot* character art
(anime, but the same seven pictures for everyone). The descriptor no longer carries an emoji
`icon`; nothing renders one.

**The portraits are the player's own data, not the app's assets** — loaded from AniList's
CDN exactly as every in-game `Avatar` already is, with `referrerPolicy="no-referrer"`, and
only for a player who imported a list. Nothing ships in `public/`, and `credits.js` carries no
entry for them; the Credits dialog says where they come from instead. They load eagerly
(`decoding="async"`, no `loading="lazy"`): the board is the first thing the hub paints and
these are its pictures.

**A tile's blurb has two homes and exactly one is ever mounted** — `blurb-overlay` and
`blurb-inline` in `index.css`, guarded by `@media (hover: hover)` and `(hover: none)`. On a
pointer it overlays the panel on hover, which costs the tile no height and gives the text
the panel's whole depth: six lines instead of two, so a 97-character blurb stops truncating
on a 136px tile. On a touch screen there is no hover to reveal it with, and an overlay left
showing at rest would bury the artwork on every phone permanently, so there it sits under
the title and the tile is simply taller. **The touch one is a line of its own, `shortBlurb`**
(2026-12-26): the full blurb was clamped to two lines with no way to read the rest.
`shortBlurb.test.js` holds it to 36 characters, two lines on a 360px phone. The overlay is a **sibling** of the marquee rather
than a child, because the marquee is `aria-hidden` and nesting the text inside would drop
the blurb out of the button's accessible name.

The logo is a human-drawn, CC0 winking girl: the phone icon is her whole head, and the top bar and the browser
tab use a closer crop, `logo-small-96.png`. Where it came from and how each icon was cut is `LOGO` in
`shared/ui/credits.js`.

**The tile and the game's cover page are one object, opened.** The tapped tile's character
goes into the game through `TileCharacterContext`, and `shared/components/ModePicker.jsx`
repeats the tile's split title and character on a neon sign in the game's colour (the colours are
`shared/ui/accents.js` and the split is `shared/utils/splitTitle.js`, shared by both so they
cannot drift). Change one, check the other.

## Pinned games

**A player can pin games to the front of the board, and that is the only reordering there is**
(2026-12-08, settled with Caden). Free drag-to-rearrange was turned down: the menu's order is
curated (the games that matter most first, which is what a newcomer handed the phone should
meet), a drag fights a phone's scroll and needs a keyboard path of its own, and every new game
would need a slot in everyone's saved order. `pinnedGames.js` keeps one list of ids per
DEVICE (`aniarcade_pinned_games`, not in `PRESERVED_KEYS`), because the board is shared at a
game night; `pinnedFirst` puts pinned games first in MENU order, then the rest, so a new game
arrives unpinned in its place and the roster `boardLayout.js` counts never changes.

**How many can play** ("3+", "3–8") sits in the panel's top-left corner, from the descriptor's
`players: { min, max? }`: literals, because importing `rules.js` would pull the game into the
startup bundle. `playerCounts.test.js` holds them to the rules sheet, whose line is built from the
rules. It is the one-device minimum (some games need more online).

**The pin is a button beside the tile, never inside it** (a button in a button is invalid and
reads as one control): each tile is a `data-tile` wrapper holding the tile and, top-right of
the panel, a 32px chip shown at rest (a phone has no hover). Pinned is the chip's FILL, violet
against dark, plus `aria-pressed`. Its name is "Pin
<title>", which contains the title, so `HubScreen.test.jsx`'s `isTile` and the bots'
tile-finder skip names starting "Pin ", and `generic.js` denies `pin ` outright. A pin moves
its tile, so `pinGame` refocuses the pin wherever it landed (React MOVES keyed nodes, and an
unpinned tile is the one moved, losing focus), scrolls it into view (`nearest`), and says
what happened in an `sr-only` status line. The portrait draw runs in board order, so a small
list fills the pinned tiles first; a pin between draws leaves each face on its game. The
record keeps menu order.

## Surprise me

**A button in the hero banner, beside Tutorial, picks a game for a group that cannot decide** (2026-12-31, settled with
Caden). It asks "How many of you?" (1, 2, 3, 4+) in place of both buttons, so the board never moves, then a
light hops over the tiles that fit, slows and stops, and that game's cover opens as if tapped.
`surpriseRun.js` is the pick (fits the group, never the same game twice running, pins count for
nothing) and its clock, `useSurprise.js` starts and stops it, `SurpriseMe.jsx` is the buttons. It had a row of its
own above the board for an hour; Caden found it stuck out. The group size and last pick are
one key per device, `aniarcade_surprise`. The light crosses only tiles on the screen, since a phone shows a
third of the board, and the pick is scrolled to. Opening anything else, or tapping a tile,
calls it off; reduced motion goes straight to the game. "4+" is the top answer, so a game needing
five players fails `surprise.test.js`: give the row another number.

## The record: a trophy in the bar

The hub page is the games and nothing else; everything else sits in the top bar's corners. The
main profile's play history (see `.claude/rules/play-history.md`) opens from `RecordButton.jsx`,
an icon-only trophy just left of the profile pill, shown only when there is a main profile. It
replaced a "Your record" card under the board (the record strip), removed because it was page
content that was not a game.

**`RecordScreen.jsx` is the whole record, and its own chunk** (`hub/onDemand.js`, preloaded at idle with the games through `preloadGames`' `also`, behind its own `ErrorBoundary subject="your record"`), a full hub view like ListManager's (`recordOf` in
`HubScreen`, `{ id, from }`). **The header (portrait, lifetime totals) sits over four tabs**
(2026-11-30, settled with Caden: one long page was about eight phone screens before the log):
Overview (streaks, a card per game in its ink with won, average place and top score,
head-to-head), Achievements, Awards, and History (every game, 20 at a time). The tabs are the
WAI-ARIA pattern (roving tabIndex, arrows/Home/End), and panels are `hidden`, never unmounted,
so Show more and open folds survive a switch. A game card shows the **average place**
(`recordDetail`'s `avgPlace`, tables of two or more), not the best: everyone who plays enough
comes 1st eventually, so a best stopped saying anything.

Its achievements are `RecordAchievements.jsx`'s two cards. `RecordMilestones`: each ladder
(games played, wins, streaks, crew, collector: `achievements.js`'s `groupMilestones`) is one
row with a pip per step and the next step's goal and count (its name is in the fold), folded over every step with its date or progress; the
single milestones are rows of their own, and each game's "ace" waits behind "Show all".
`RecordCollection`: every game's ten titles from its descriptor, earned ones with a count, as
"Hall of fame" / "Hall of shame" (the code's `roast`; never renamed in data, which would orphan
tallies). Each game's titles are folded behind its ink bar, which carries "n / 10": open, the
fourteen blocks were ~4,300px on a phone. **A chip is a button**: tapping it shows what the
award takes under the chips (locked ones too), from the game's `awardMeanings.js`, which the
record chunk reads with an eager `import.meta.glob` — never the descriptor, which is in the
hub's startup bundle. Its header's totals are lifetime, from the achievements' counters, since
history keeps only 200 lines (`.claude/rules/play-history.md`). It opens from the bar's trophy ("Your record") and from a trophy on
every profile-picker row — any profile, because every profile seated at a local game here is
recorded — and its back step returns where it came from ("← Hub" or "← Profiles"). It reads
storage once per mount, which is enough because nothing records while the hub is on screen. Its
log rows are `RecordLine.jsx`. The picker's trophy is a bare glyph like delete's rather than a
block like edit's: a third block squeezed the name to a few letters on a phone. The playtest
fallback denies both ways in.

**One line on the menu points at it, once** (`recordTip.js`, 2026-12-27): "Your wins and achievements
are saved here", after the main profile's first finished game, until it is pressed, dismissed or any
record is opened. The trophy has no word beside it. A tour that opens by itself was turned down with Caden:
players skip long directions, and a new one has no friends or achievements to be shown yet. (The one there is
has to be asked for: "Kachi, the guide".) So teach
a feature with one line where it first matters. Friends are taught in the "Add friends" card
(`AddFriends.jsx`), groups by "Save this group?".

## Invite links skip the front door

An invite link (`shared/utils/inviteLink.js`) opens its game with no title screen and no
menu: `HubScreen` seeds `titleSeen` and `gameId` from it in their initializers, marks the
title seen for the session, and takes the invite off the address bar. The wipe does not run
for it — there is nothing on screen to wipe from. `backToMenu` drops any invite still
pending. A link to a game this build does not have opens the plain hub.

## The Friends page

The bar's Friends button (`FriendsButton.jsx`, its word shown at every width: it is the menu's only way
to a room code) opens `FriendsScreen.jsx`. `FriendsList.jsx` is first (`friends.md`), then `GroupsCard.jsx` (`groups.md`), then `JoinRoomCard.jsx`: it takes a code and opens the
right game (`online-rooms.md` has the lookup) through `followTable`, like "Next game", so the player
lands in the room or on the profile picker. A friend's invite (`GameInvite.jsx`, over any view, on demand)
goes the same way. An old `/?crew=` link opens the plain menu. Join a room was a
wide button under the hero for a day; Caden moved it here on 2026-12-26. The bots deny the button.

## The first-visit welcome

`WelcomeModal.jsx` opens over the board when this device has **no profiles at all**: "Add my
list" (the import that makes the profile, `ListImport` with no profile), "Show me the tutorial" and "Not
now". Never over an invite — it already knows what the player came for — and once
answered, never again (`welcomeSeen.js`, localStorage, not in `PRESERVED_KEYS`); the one-line hint and the bar's Set profile stay for later visits. The
playtest fixtures seed profiles, so the bots never meet it, and `generic.js` denies its
buttons anyway.

## Kachi, the guide

The girl on the logo, named and given a manner on 2026-12-31 (Caden): an arcade regular, sure she'd beat you.
She is a big character who stands in the screen and talks in a speech bubble (she was a small face beside text
for a day). `shared/components/Kachi.jsx` is her and the bubble; how she talks is in `.claude/rules/copy.md`.
She is on the welcome, the first rules sheet a device ever shows (`readAnyHowToSeen`), the record tip (`TrophyTip.jsx`),
the empty friends list and record, an unlock on final results, and (silent, no bubble) the error screens.
**Keep her rare**: not on every results screen, and not on `GroupBoard`, where an empty month is normal.

- **She always stands behind something**, a panel's edge or the screen's: her legs stop at the picture's foot.
- **Her styles are `Kachi.css` and `KachiTour.css`, never utilities.** A new class in any `.jsx` lands in the startup
  stylesheet, which has a tight budget. So nothing the hub loads at the start may import `Kachi.jsx`.
- **Pictures are `public/kachi/`, about 375 KB stored on every phone**: pose-face files that share one crop, one of her
  scarf's tails behind any of them, and the start screen's. The tails end inside the picture in a curl, and the left one is the
  furthest left anything of hers goes: a panel's margins (`Kachi.css`) and `TAILS` in `tourLayout.js` are measured to it, so a
  redrawn scarf or arm means measuring both again. The start screen's picture has a scarf that runs off the
  artist's canvas from 51% down, so its counter always covers it from there (`--seen` in `TitleScreen.css`). Her pointing
  arm is another character's long sleeve: her own, bent at the hip, looked short and thin when turned (Caden). A new one comes out of the script `credits.js` names, never a generator.
- Beside a dialog's panel when the window is wide, over its top edge when not (`place="dialog"`); on a phone's rules
  sheet she is inside the part that scrolls (`place="sheet"`), so she never costs it a rule.
- `ErrorBoundary` draws its own `<img>` and sizes it inline, and the old icon comes back if it fails.

**Her tour (`KachiTour.jsx`) never opens by itself**: "Show me the tutorial" on the welcome, which comes back
when it ends, or "Tutorial" in the hero banner (it was "Tour" in the footer, where nobody saw it). Four steps over the real menu, dimmed and inert, with a light on what she
points at: the first tile, Friends, the trophy (found by `data-tile` and `data-tour`). Tapping the lit thing is Next and
opens nothing (Caden); other taps do nothing. No trophy without a profile, so that step lights Set profile; no Friends step in a build
without online; and every step reads well with no light at all. `tourLayout.js` decides where she, the light and the words go,
and holds the rule that nothing covers what she points at: she shrinks, turns round or puts her hand down first. On a phone the cut edge at her hips stays behind the words' box. It works in
pixels, so it is handed the page's rem, which grows on tablets and monitors.

## How to play, and feedback

**A game's rules sheet opens by itself once per game per device, over the cover**
(`howToSeen.js`, one localStorage list of ids, not in `PRESERVED_KEYS`), invite links
included — a friend joining by link is the newest player at the table. `openGame` sets it
inside the wipe, so it is up when the cover appears; closing it any way marks it seen. After
that the top bar's "How to play" (`HowToButton`, passed as the bar's `end` while a game is
open; icon-only on a phone, with its words from `sm`) brings it back on any screen, and the
cover has a labelled one under the mode cards (`ModePicker`, through
`shared/context/howToContext.js`, which HubScreen provides; null for a game mounted alone).
**The sheet is one page** (Caden, 2026-12-26; it was paged, mostly blank): 150 words at most, the
panel capped to the screen with only the rules scrolling on a small phone, and one big "Got it"
always in view, which is the name the bots close it by. Both dialogs render outside the view branches, since the
feedback box opens from the menu's footer ("Feedback", beside Credits) and from a sheet's
"Send feedback", which arrives with the game chosen. `renderArcade` marks every game seen
unless passed `{ showHowTo: true }`; the bots close a sheet by "Got it"
(`playtest/core/generic.js`'s `closeRulesSheet`) and never open one.

**The footer says what the arcade is, and links Feedback, Privacy and Credits.** Its sentence
is the disclaimer ("A fan project, not affiliated with any studio or list site"), on the page
because one behind a link is seen by nobody; the full sentence opens `CreditsModal`.
`PrivacyModal.jsx` is the privacy note (on demand since 2026-12-06 with the other footer
dialogs; loaded on demand ALONE it once made Rolldown split `shared/ui` into a second preloaded
chunk, about 1 KB more to start with, so measure such a move as a set), and **each of
its sentences is a claim about the code** — its header lists what every one rests on.
Something new stored, a new service contacted or a new field on a report means changing the
sentence in the same commit.

## Title, hero and wipe

**`TitleScreen` greets every new tab, and anybody back after 30 minutes without a touch** (Caden, 2026-12-31;
it was once per tab, so a tab left open came back to the menu). `titleSeen.js` keeps the time of the last touch in
sessionStorage, so a refresh mid-game night still lands on the hub; `useIdleTitle.js` notices the time passing, on the plain
menu only, never over a game, a list or a dialog. Its press is also the user gesture the
sound engine needs, so the hub's first tap is not the one sound nobody hears.

**It is one room, not layers** (Caden: the parts felt "plastered on"): Kachi's arcade at night. The covers are its back wall,
the title is a hanging sign, she stands behind the counter, silent, and Press start is on the counter. One light, where she
stands (`--at`), falls on all of it. Anything added has to be a thing in that room. Her picture is a plain `<img>`, and all of it is
placed by `TitleScreen.css`: the sign beside her when wide, over her head when upright.

**An open page moves to a new build by itself** (`useFreshBuild.js`, `shared/services/freshBuild.js`): it reads `/version.json` when
the tab comes back, on each return to the menu and every half hour, and reloads only on the start screen or the plain menu. A
new dialog over the menu must be in HubScreen's `bare`, or a reload can take it away.

**The hero is height-capped (`h-44 sm:h-48`)** because the hub's height belongs to the board;
it carries the page's one h1 and the Surprise me and Tutorial buttons (under the words on a phone, in the corner from `sm`) over a wall of the player's covers (`PosterWall`), dark on the left
where the words are.

**Changing scene is the lights going down and up, never a slab** (Caden, 2026-12-31; a pink slash crossed the screen
before, the same for everything). `useWipe.js` is the clock: it swaps the screen in the dark and ignores any press until
it is over, since two taps on two tiles would otherwise queue two swaps. **The lights come up only once the new screen is
built**, for their full length: on one fixed total, a slow build came out of the flight, which stuttered and then rushed. It is timers, never `animationend`. The overlay in
`HubScreen` (`[data-wipe]`, `.lights` in `scene.css`) catches pointer events meanwhile. Tests that press again must wait for
`[data-wipe]` to leave the DOM, which is what `findTile` / `findHub` in `src/shared/testing/hub.js` do. Reduced motion swaps
immediately.

- **A tapped tile flies to the cover's sign, and back** (`SceneGhost.jsx`, between `[data-tile]` and `ModePicker`'s
  `[data-cover]`). With nothing to fly between it is only the lights. The game just left keeps its face on the board
  (`redrawAround`), since it is seen going home.
- **It relies on preloaded code rendering at once** (`lazyGame.js`): React's own `lazy` shows its fallback for 300ms even
  for code already here, and the tile had nowhere to land.
- **The rules sheet waits for the tile to land** (`sheetGame && !wiping`). It opens by itself the first time a game is
  opened, and used to come up over the flight.
- **Press start: Kachi lets you in** (`Doorway.jsx`, Caden's idea, 2027-01). She steps aside, the door behind her opens, the counter
  parts, and you go through into an aisle of machines; then the board stands dark and a quarter of its tiles flash on
  with each of four notes (`.power-on`; it was all of them in 0.4s, and nobody noticed). The first-visit welcome waits until they
  are lit. The aisle is one flat
  SVG on purpose: as CSS 3D panels it ran at half speed.
- **Its sounds stand in for the click, never on top of it** (2027-01-01): `lights` as a tile is tapped and `whoosh` as it
  flies, `home` on the way back (`SceneGhost.jsx`), Press start is the button's own click, then a neon `hum` under the walk in and a `blip` for each quarter of the tiles (`Doorway.jsx`).
  When `SceneGhost.drawn()` is false (reduced motion, not loaded yet) it is the plain `select` or `back`, from `openGame`
  and `backToMenu`, which is why `HubButton` is silent inside a game. Surprise me climbs (`hop`) to a `tada` shorter than
  `LAND_MS`; `tick` is a clock running out and nothing else.
- The browser's back button is ignored during it too (`shared/services/browserBack.js`; `.claude/rules/shared-screens.md`).
- `SceneGhost` (with `Doorway`) and Surprise me's clock (`surpriseRun.js`) are on demand: the first screen draws without them.

## Games load on demand

Every game's `Component` is `shared/utils/lazyGame.js`'s `lazyGame(() => import(...))`. The
registry used to import all seven eagerly, so the menu could not paint until every game,
Firebase and dnd-kit had arrived: one ~1 MB file (301 KB gzipped) before the first tile.
Startup is now ~360 KB (112 KB gzipped, measured 2026-10-28 with AniChain in). Count the entry
AND every chunk `index.html` preloads: Vite 8.3's Rolldown folds most of them into the entry,
which took the entry alone from 68 KB to 112 KB with the total unchanged. Each game is its own chunk, and Firebase sits in a
shared one that only a game pulls in. `.size-limit.js` reads that set out of the built `index.html` (2026-11-16: 116.8 KB of script once the record page became its own chunk; a fixed file list under-counted the day Rolldown split the entry). It was first a JSON list of (the
`index-*` entry, the Rolldown runtime it preloads, and the stylesheet): 114.8 KB of script and
14.0 KB of CSS on 2026-11-13 against limits of 120 and 15, checked by `npm run size` in CI.
Since 2027-01-01 it counts Brotli, as Hosting sends it: 91 KB of script, 58 of it React, against 100. The
limit is an alarm with room in it (root CLAUDE.md), so these older gzip figures are history, not a target.

**The hub's own rarely-opened screens load the same way** (`hub/onDemand.js`, 2026-12-06):
the record page, the profile picker, the list editor, the first-visit welcome, the rules sheet
and the footer's Feedback, Privacy and Credits. The picker, editor and welcome are the three
ways into `ListImport`, the largest thing the hub carried; moving them all took startup from
119.71 KB to 100.05 KB. A full view (record, list editor)
waits behind `ViewLoading` in its own `ErrorBoundary`; a dialog goes through HubScreen's
`OnDemandDialog`, a boundary with `dialog`, so a chunk that never arrives says so in a Modal
with Reload and Close rather than a screen under the board. **Its Suspense shows nothing**,
so a component test that opens one awaits it (`findBy…`), and `HubScreen.test.jsx` preloads
`HUB_VIEWS` in `beforeAll` as it does the games. A new hub dialog that is not on screen at
start belongs in `onDemand.js` too.

**The tap is not slower, because the hub preloads.** `preloadGames` runs once the menu is up
and the browser is idle (`requestIdleCallback`, or a one-second timer on Safari, which has
none), one game per idle moment in menu order, and `preload()` is memoized, so a tap racing the preload shares its request. It skips
**Data Saver** users, who pay the on-tap load instead — someone who asked their phone to save
data should not download six games they never open.

**`GameLoading` covers a wait, and only a real one.** It renders nothing for its first 200ms:
a load that finishes in a few frames would otherwise flash a whole screen for one paint, and
past that a tap with no visible answer reads as a tap that did not register. It wears the
game's accent, so it reads as the tile opening.

**A download failure is not a crash, and `ErrorBoundary` must not treat it as one.**
`lazyGame` tags it `gameLoad`, and the boundary shows "Couldn't load this game" with Reload
and Back — never Reset, which would clear saved rooms, tier lists and settings to fix a
dropped connection. The failure that will actually happen is a tab left open across a
deploy (rarer since `useFreshBuild.js`, but a deploy can land mid-game): chunk filenames are content-hashed, so the old ones are gone, and hosting's
catch-all rewrite answers them with `index.html`. A reload fetches the new names. A phone
with the service worker (root CLAUDE.md, "Offline") is spared this — the previous build's
chunks stay in its cache for the page still running it — but everyone else is not, so the
screen stays. The failed promise is forgotten rather than memoized, so Back and a second tap
genuinely retry.

`HubScreen.test.jsx` and `everyGame.test.jsx` preload every game in `beforeAll`. The first import of a game under
vitest transforms its whole folder, which can outlast `findBy`'s one-second wait on a cold
run; preloading makes each test time the hub rather than the compiler, and the tap still
goes through Suspense.
