# AniArcade — game ideas not built yet

Context for the new chat: AniArcade (this repo) has 17 games — AniGuess, AniTune, AniRank,
AniFake, AniWave, AniTag, AniQuiz, AniTurf, AniPeek, AniOut, AniName, AniChain, AniDraft, AniSketch,
AniFrame, AniDodge, AniAct. Every game has
a local (pass-and-play) and an online (Firebase room) mode, a rules sheet, a playtest bot
strategy and a smoke test. Read CLAUDE.md first. Things that shape any new game:

- Data available per player: their imported anime list (show title, studio, debut year,
  source, format, genres, episodes, score, popularity) and each show's characters (name,
  role Main/Supporting, gender, portrait, short description, favourites). The fact pack
  (public/facts/) adds ~1000 popular shows: tags, staff, theme songs, Japanese voice
  actors, main/supporting casts, episode titles, and characters' looks (hair and eye colour).
  Quotes exist only as AniQuiz's hand-curated famous lines (aniquiz/famousLines.js). There are
  NO synopses or power data anywhere.
- Big tile words already taken: GUESS TUNE RANK FAKE WAVE TAG QUIZ TURF PEEK OUT NAME CHAIN DRAFT SKETCH FRAME DODGE ACT.
- All 17 accent inks are taken (the newest is pine, AniAct's); a new game needs a new
  decorative colour token in src/index.css (+ accents.js, Badge, Wordmark, Lobby,
  OnlineIdentityCard maps). Each token's comment carries its two contrast ratios.
- No third-party network in local play; anything new (e.g. quotes) ships as a static file.
  The exceptions so far are AniTune's songs and AniFrame's episode stills (Crunchyroll's
  images, listed on AniList as `streamingEpisodes[].thumbnail`, ~64% of the catalog).
- Reusable pieces added with AniChain: a shared Red/Blue team split and teams card
  (shared/utils/teams.js, shared/components/teams/ — the crown is optional), and a
  partial-name guess matcher (shared/utils/nameMatch.js: "Kakashi" counts, "Uchiha" doesn't
  when several people share it). Any typed guess-the-character game should use the matcher.
- Games should be original designs in a genre, not a version of a specific existing game.

## Built: AniChain (was idea 1)
Two clue-givers alternate one word each toward a secret character. Shipped with three table
shapes (one pair vs everyone, rival givers, team pairs), one guess per word, and banned
words (name, show title, other cast). Notes in src/games/anichain/CLAUDE.md.
Since shipped: a per-word clock and typed words for local play (both settings).

## Built: AniDraft (was idea 2)
Every player drafts a team: five roles dealt from a deck of 30, one shared board of
characters from the table's lists, a snake draft into the roles, then a secret vote per role
(never your own team), a point per role won. Notes in src/games/anidraft/CLAUDE.md.
Since shipped: a typed "why" line per pick for the vote, and a host-written role deck
("Built-in deck" / "Built-in + mine" / "Only mine"), a "Best build" game (five characters' best
bits, one vote on the whole build), and random characters instead of the board.

## Built: Famous Lines (was idea 1)
A topic inside AniQuiz, not its own game: finish a famous line (multiple choice only, since
translations differ), say who says it, or name the show. A hand-curated list of 380 sourced lines,
`src/games/aniquiz/famousLines.js`, anime lines only, spoilers allowed, filtered to the table's shows like every
other topic. Notes in src/games/aniquiz/CLAUDE.md. Growing the list is the obvious next step:
every entry needs a certain wording and speaker, and three decoys that don't mean the same.

## 3. Redacted bio
A character's description with names blanked out, revealed one line at a time; guess
earlier for more points.
- Data: character descriptions are on profiles (trimmed); names must be redacted reliably
  (the character's own name parts, the show title, other cast names). AniChain's
  bannedWords (src/games/anichain/chainWords.js) already builds exactly that word list.
- Guesses can reuse shared/utils/nameMatch.js.
- Overlap: AniPeek's hint cards are similar; descriptions are short, so maybe 3–4 reveals.
- Open questions: buzz-in vs everyone answers, typed vs choice, how much to redact.
- Verdict (2026-12-27, judgement only): very doable. First check how many characters have
  descriptions long enough to play with.

## 4. AniPitch — pitch a made-up anime
A comedy party game in the pitch-and-vote genre. Design our own loop rather than following
any existing card game's rules.
- Round: each player is dealt prompts (e.g. a genre, a setting, a trope, a twist) and
  pitches a made-up anime; the table votes for the best pitch.
- Data: none from lists; needs a hand-written prompt deck shipped as a file.
- The arcade has no pure-comedy game yet, and it works with no imported list.
- Local: pitches spoken aloud, votes passed round. Online: typed title + one-line pitch.
- Open questions: prompt categories, what makes the loop our own (e.g. a twist dealt
  mid-pitch, pitches built from the table's own shows), typed vs spoken, vote rules, rounds.
- Verdict (2026-12-27, judgement only): the recommended next game. No technical obstacle; it
  depends on how funny the prompts are.

## Built: AniSketch (was idea 5)
Draw a character from your list against the clock; everyone else names them, typed online
(judged on the drawer's phone with the shared name matcher) and shouted on one device. An SVG
pad, strokes in their own room node in chunks. Notes in src/games/anisketch/CLAUDE.md.

## Built: AniOut "Groups of four" (was under "Also considered")
Sort 16 characters into 4 hidden groups of 4, each joined by something no other card on the
board has; every board sorts exactly one way. A mode on AniOut's settings card. Notes in
src/games/aniout/CLAUDE.md.

## Built: AniFrame (Caden's idea 3, 2026-12-08)
Name the anime from one frame of a random episode, which zooms out in four steps over the
answer window. AniTune's three modes, sharing its round in src/shared/showGuess/; frames from
the table's lists or any popular show; every season, with a setting for naming it. Notes in
src/games/aniframe/CLAUDE.md.

## Built: AniDodge (Caden's "Dodge the judge", 2026-12-10)
One judge for the whole game; every round a prompt, and the judge and every dodger type one
answer in secret. A dodger loses a life for saying what the judge said, or for an answer that
doesn't fit, a blank or a repeat; last dodger standing wins. Prompts narrow round by round,
dealt (default), picked by the judge from three, or written by the judge. Notes in
src/games/anidodge/CLAUDE.md.

## Built: AniAct (Caden's "Anime charades", 2026-12-27)
Two teams, one actor at a time, their own team guesses: a card named in time is a point. Cards
are characters, shows and a handwritten deck of famous moves (src/games/aniact/moves.js). Local,
and online for a table that can see each other. Notes in src/games/aniact/CLAUDE.md. Growing the
moves deck is the obvious next step.

## Built: "Best look" in AniRank (Caden's "rate the baddest", 2026-12-27)
An opinion question about character design, hair and outfits.

## Next: guess the anime by emojis (Caden's, 2026-12-27)
Chosen as the next build after AniAct; it needs a plan of its own.
- Round: the emojis of one show appear one at a time; name it earlier for more points. It can
  run on the shared round in src/shared/showGuess/ (AniTune's and AniFrame's).
- Data: a few hundred handwritten puzzles shipped as a file. The game is only as good as that
  list, and regular players will eventually have seen them all.
- The app draws no emoji anywhere else (.claude/rules/styling.md), and phones draw them
  differently, so decide how they are drawn first.

## Later: swipe and guess your friends (Caden's "smash or pass", 2026-12-27)
Each round asks a yes/no question about a run of characters ("On your crew?", "Survive a road
trip with them?", "Trust them with your phone?"). Everyone swipes in secret, then guesses what
the others said. Settled with Caden: mixed questions, never a sexual one, because many of these
characters are minors and the arcade stores no ages.

## Parked: guess the character's voice (Caden's, 2026-12-27)
There is no known free, legitimate source of voice clips: AnimeThemes has openings and endings
only. The fact pack does name Japanese voice actors, so a text question ("who shares a voice
with…?") is possible, but AniQuiz is the place for it.

## Caden's other ideas (2026-12-08), with what each would take
Brought with AniFrame; Dodge the judge is built (above), two were dropped ("Also considered", below),
and these four are not built. Feasibility as assessed that day, each with a verdict from 2026-12-27
(judgement only, nothing prototyped):
- **Dub the line.** A clip with an iconic voice line plays, then plays again while a player
  records their own take over it. The arcade has no anime clips (AnimeThemes is openings and
  endings only, no dialogue) and no hosting for user audio on the free tier. Doable without
  clips: show a famous line (aniquiz/famousLines.js) and record each player with the phone's
  mic for the table to hear back on one device, never uploaded.
  Verdict: only that text version is realistic, and it loses "hear it, then copy it"; online
  would mean sending recordings between phones.
- **The column.** A column of linked words with only first letters showing, each connected to
  the one before; players race their columns in alternating turns and may spend a turn on an
  extra letter. Needs a chain generator over the data's links (character → show → studio →
  show → voice actor), which is the hard part.
  Verdict: generated chains could feel obscure; handwritten ones are better but run out.
- **Guess the moment.** Each player picks an iconic moment and the table asks questions to
  work out each one. Close to AniGuess's ask-and-answer loop over moments instead of
  characters; there is no moment data, so players would describe their own.
  Verdict: easy to build, but it plays a lot like AniGuess.
- **Shout over the music.** Answer survey-style questions with what most people picked while
  loud music plays over the question. "Most people" needs survey data the arcade lacks (the
  table's own answers could stand in), and the noise would have to be on-device audio only.
  Verdict: easy to build, but the table's own answers are a weak "most people" with 3 or 4 players.

## Also considered
- Higher or lower on show stats: skipped because AniRank already ranks by facts.
- Voice-actor categories in AniName: left out because the data is too thin.
- Secret numbers (Caden's, 2026-12-08: guess five numbers about a character): dropped 2026-12-27.
  Many characters have no age, height or birthday on AniList, and few fans know them, so it
  would mostly be blind guessing.
- Silhouette (Caden's, 2026-12-08: name the character from a blacked-out outline): dropped
  2026-12-27. Portraits are mostly head-and-shoulders, so many outlines would look alike apart
  from the hair, and every cut-out would need checking by hand.
