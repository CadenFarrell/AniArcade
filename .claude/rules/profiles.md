---
paths:
  - "src/shared/hooks/useProfile.js"
  - "src/shared/hooks/useRepublishProfile.js"
  - "src/shared/hooks/useAutoSeat.js"
  - "src/shared/context/ProfileProvider.jsx"
  - "src/shared/context/profileContext.js"
  - "src/shared/components/ProfilePicker.jsx"
  - "src/shared/components/ProfileButton.jsx"
  - "src/shared/components/RenameProfile.jsx"
  - "src/shared/utils/renameProfile.js"
  - "src/shared/components/PortraitPicker.jsx"
  - "src/shared/components/PlayerSlots.jsx"
  - "src/shared/components/ListImport.jsx"
  - "src/shared/utils/profileStats.js"
  - "src/shared/utils/profileMerge.js"
  - "src/shared/utils/character.js"
  - "src/shared/utils/franchise.js"
  - "src/shared/utils/autoSeat.js"
  - "src/shared/services/storage.js"
---

# Profiles and identity

The key name and the `useProfileStore` rule are in the root `CLAUDE.md`.

**What a profile stores** — anything not listed here is simply not there at read time:

| entry | stored fields |
| --- | --- |
| anime | `id`, `title`, `characters`, plus the `STAT_KEYS` in `profileMerge.js` (`coverImageUrl`, `startDate`, `episodes`, `averageScore`, `popularity`, `format`, `studio`, `source`, `season`, `seasonYear`, `duration`) |
| character | `id`, `name`, `role`, `gender`, `imageUrl`, `description`, `favourites`, `genres` |

**Every read runs `normalizeProfile`**, which repairs older shapes without a migration flag and
guards missing `animeList`/`characters` — the picker renders EVERY saved profile, so one
half-shaped profile takes the hub down on mount.

**The import fetches far more than a profile keeps:** `fetchUserAnimeList` returns much more per
show than `mergeAnimeIntoProfile` persists, and anything outside the root table is dropped at
`ListImport.runImport` — read the stored shape, never the fetch shape.

**Missing is not zero.** Show stats are absent on profiles imported before them; a re-import
fills them through `backfillStats` (never overwrites). A feature ranking by one treats missing
as "not eligible" and says so on screen, the way `anirank/axes.js`'s `valueFor` returns `null`
and its setup offers a re-import — AniRank's release-year mode once dealt zero cards because it
read the fetch shape, not the stored one. Character `favourites` is written `?? 0`, so an
unmeasured character reads as unknown: handle none / partial / full coverage, and the partial
case looks healthy (`fameFloor` in `anifake/utils/pool.js`, argued in its CLAUDE.md). A
re-import repairs a saved character only through `addOrBackfillCharacter`
(`.claude/rules/list-import.md`).

**Two layers.** `useProfile.js` is storage only — stateless, every call re-reads localStorage,
and it owns `aniarcade_active_profile` (the main-profile pointer). `ProfileProvider.jsx` holds
the one copy of the map; a write through `useProfile()` directly reaches storage and re-renders
nothing else, which is silent data loss now that one profile is shared everywhere. The
provider's `profilesRef` is load-bearing: two writes in one handler close over the same render's
map, and without it the second persists over the first.

**Online, the room holds a COPY of each profile** (the player record in `state/` is the profile,
lists and all), written only at `createRoom`, `joinRoom` and `updateMyProfile`; `saveProfile`
stops at storage and the provider. Every lobby that reads a list calls `useRepublishProfile`,
which republishes when `profileFingerprint` says the two diverged — AniTag's too, though it
reads no list, because the fingerprint counts `portraitKey`. Import into `activeProfile`, never the room copy: that is a
join-time snapshot through RTDB, so merging from it rolls back later edits and drops the
empty-array fields the import checklist reads.

**The profile is picked once, in the hub** (`ProfileButton` → `ProfilePicker`), and every game
inherits it. The picker's `'main'` mode writes the active id; `'add'` hands a profile to a local
roster and must never touch it (`createProfile` vs `ensureProfile`). No "type your name" box on
any screen: ids are folded names (`profileIdFromName`), so a typo mints a new empty profile
indistinguishable from a lost import — the reason the picker exists. **"New profile" is the
import:** `ListImport` with `profile={null}` names it after the account (editable; required for
a file), merges into a saved profile the name folds onto, and creates nothing until Done. "Just
a name, no list" is for a guest with no tracker.

**Every local setup seats the couch** (`useAutoSeat.js` over `utils/autoSeat.js`): it opens
with the table this device last STARTED **any** game with (the `'*'` entry, `LATEST_TABLE`, of
`aniarcade_last_tables`, written on local Start only), falling back to that game's own last
table, then tops up to `MIN_PLAYERS` from whoever the main profile last played with (history
names people, and a folded name is an id), then the picker's order; AniDraft trims to its
`MAX_PLAYERS`. Seating each game's own table was a bug (2026-11-30): a table of four switching
to a game it last played as three came out three. AniRank, AniTune and AniQuiz seat it too, at
a minimum of one (Caden's call, the same day: a game night moves one couch between all of
them). The key rebuilds on Start, so it is not in `PRESERVED_KEYS`; the bots read the seat count
off the screen (`generic.js`).

**Identity is by name, never id:**

- `characterNameKey` (`character.js`) folds diacritics: AniList ids and ListManager's old
  `Date.now()` ids share no id space, and one person appears under several season titles.
- Shows group by `franchise.js` (AniList relations on import, title heuristic offline) and
  merge by `profileMerge.js`, falling back to a shared-cast heuristic because neither ids
  (`anilist_anime_<id>` vs `<player>_anime_<n>`) nor titles line up across sources.
- Characters come as a `genres` array (AniList) or a `genre` string (old hand-made);
  `normalizeCharacter` collapses them so consumers never branch.

Nothing on a list is typed by hand — AniList search or an import, and the one edit is deleting a
whole show (`.claude/rules/list-import.md`).

**Getting a profile onto another device is signing in with Google (`accounts.md`), or importing the same
list there.** Backup codes
(`saves/{code}`, a cross-device sync with no sign-in) were built and removed: nobody keeps a
code, and a re-import already rebuilds everything a profile holds except its play history. The
effort went into making the import fast instead (`.claude/rules/list-import.md`).
`requestPersistentStorage` (`services/storage.js`) asks the browser to keep the site's data
(Safari otherwise wipes it after seven days unvisited), from inside an import's Done, because
Firefox asks the player, and only from a gesture.

## Renaming

The id is the folded name, so a rename MOVES everything filed under it (`utils/renameProfile.js`, Caden
2027-01-01). **A new storage key filed by profile id, or holding players' names, goes in there too**, with a
line in its test, or a rename strands it. Other profiles' games on this device show the new name as well;
friends' phones keep the old one for past games.

- Only from the menu: the picker's pencil, then Rename (`RenameProfile.jsx`). `ListManager` draws it only when
  handed `onRenamed`, because AniGuess opens that page mid-game and a game holds the old id throughout.
- So paused games and saved room seats the player is in are deleted, and the dialog says which first.
- Profiles are written first. If the browser refuses that write, nothing else has moved.
- A record left by a deleted profile of the new name is joined with `mergePart`, never overwritten.
- The main profile's new name goes to friends' lists and groups (`tellMyName`), if that connection is already up.
- Two signed-in devices that both changed things while apart can bring the old profile back: delete it.

## English or Japanese names

One setting under the gear, on the menu only since answers match by name (`services/nameStyle.js`, `aniarcade_name_style`, English by default)
covers what a character is called and which half of the name comes first (Caden, 2026-12-29). All of it goes
by AniList id, never by name, since other shows have a Kasumi too. `shared/utils/dubNames.js` applies it:

| | English way | Japanese way | from |
| --- | --- | --- | --- |
| long vowels AniList writes out | Satoru Gojo | Gojo Satoru | `shortNames.js`, generated |
| official spelling goes its own way | Tohru Honda | Honda Tohru | `addSpellings` rows in `dubNameTable.js`, by hand |
| renamed by a dub | Ash Ketchum | Satoshi | `addDubNames` rows in `dubNameTable.js`, by hand |
| AniList's order is one nobody uses | Monkey D. Luffy | Monkey D. Luffy | `addFixedNames` rows, same file |
| everyone else | Light Yagami | Yagami Light | `familyFirst.js`, generated |
| Western names | Edward Elric | Edward Elric | not in the list |

- **`npm run generate:names`** writes `familyFirst.js` from the native spelling: run together is family-first,
  split by a dot is a foreign name (`nameOrder.js`). A character newer than the last run reads given-name-first
  everywhere. `--review <file>` lists everyone, for finding new `addFixedNames` rows.
- **Long vowels are dropped in both styles** (Caden, 2026-12-31: "Gojou" and "Yuuji" are not how English spells
  them). The same run writes `shortNames.js`: the rule and its traps (Inoue, Kuroo, Lelouch) are in `longVowels.js`.
  Characters only, never voice actors or staff. **Wrong for somebody? Add an `addSpellings` row**: rows go by id and
  mend lists already saved, while taking them off the generated list does not, since the letter is gone.
  `--review` marks likely ones with a "?".
- **By id, not a field saved on the character:** older lists would lack it, and one room would hold Yagami
  Light and Light Yagami as two people. A turned name carries `familyFirst` only so it can be turned back.
- **`ProfileProvider` applies the style as it hands profiles out**, so what is stored may
  be in either and switching never needs a re-import. `mergeAnimeIntoProfile` matches by name, so
  it turns both sides English first, or a re-import would add Satoshi beside Ash.
- **Neither table is in the hub's startup bundle**: the provider downloads `dubNameTable.js` once mounted,
  and `familyFirst.js` only for the Japanese way. Code that merges, matches or enters a room imports the first
  directly, and awaits `loadNames(style)` for the second.
- **A room has one style, the host's** (`state/names`, stamped by `createRoom`). `joinRoom` and
  `updateMyProfile` put each list into it, or one table would hold Ash and Satoshi; if the names cannot be
  downloaded the join fails. `smoke/names.smoke.test.js`. `currentNameStyle()` is the room's or the device's.
- **The fact pack is keyed by AniList's names**, so `useFactPack` and `usePackBackfill` hand it out through
  `packInNameStyle` (`packNames.js`). Never look a list's character up in the raw pack.
- **A typed answer may be either spelling** (`foldVowels` in `character.js`: gojou, gojo; tooru, tohru, toru), **either name, in either order.** `nameMatch.js` retries with `otherName` only when the
  typed one belonged to nobody; search boxes use `nameFinds` (`character.js`), not `includes`.
- Voice actors, staff and singers stay given-name-first.
