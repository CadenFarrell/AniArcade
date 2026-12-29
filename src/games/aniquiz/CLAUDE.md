# AniQuiz — design notes

Loaded when Claude works on files in this folder. Moved here from the root `CLAUDE.md`,
which still holds the cross-game architecture these notes build on (rules.js, online rooms,
presence, settings, profiles, styling).

**Never read `famousLines.js` or `clues.js` whole** (~120 KB and ~80 KB, about 30k and 20k
tokens). `node scripts/famous-lines.js` gives the count, the lines-per-show shape and any
duplicate; `--show <title>` lists one show's lines, and `--missing 40` lists the most popular
pack shows that have none, which is where a new batch starts; `--unchecked` lists the lines no
source confirms yet. `node scripts/check-lines.js` checks every line against subtitles,
Wikiquote and Fandom wikis (below). The entry rules and fields are the file's first ~100 lines (`Read` with `limit`). Add a show's lines after its own `// ── Show ──`
block (Grep for it) or as a new block at the end, and let `famousLines.test.js` judge them.

## AniQuiz: the fact pack's game

`games/aniquiz/` (id `aniquiz`) is anime trivia, one player per clue: casts, portraits,
premiere order and fan favourites for casual fans, and the credits (studios, directors,
composers, source material, theme songs, air dates, voice actors) for the rest, all out of the
fact pack bar the portraits. It has two formats over one clue generator — a **board** (category columns, a Daily Double, a
wagered final) and a **quick quiz** (a straight run, easiest first) — and two answer styles,
multiple choice and typed.

**`clues.js` turns the pack into clues, and a clue carries everything grading needs.**
`accept` is a list of folded answers and `rules.js` grades by membership in it, never by
consulting the pack. That is what lets a room grade inside a transaction on any device,
including a guest whose pack failed to load: only the host needs the pack, to deal. A guest
without it loses nothing but typed-answer suggestions.

**Typed clues get short answers too, added at the deal** (`withShortForms`, 2026-12-26): one name of
a person, the opening words of a title, an abbreviation ("jjk"), each only when every answer in
the domain it fits is accepted. So "Ackerman" counts for "name a main character" of the show and
not for either of them alone. `isCorrect` also forgives one letter in a long word
(`nearlyAccepted`), never for multiple choice, numbers, colours or lines.

**Clues run both ways, and a reverse clue accepts every show in the WHOLE pack that fits it.**
"Bones animated this 2016 TV series" has more than one right answer, and marking a player
wrong for naming the other one is the game lying. The intended show leads the reveal and the
rest are listed as `alsoAccepted`. Distractors exclude everything in `accept`, so a "wrong"
option can never be marked right; `clues.test.js` checks every candidate in a synthetic pack
for exactly one accepted option. A description that fits more than `MAX_ACCEPT` shows is not a
clue and is dropped.

**Difficulty is obscurity and field blended, and obscurity is a percentile WITHIN THE POOL IN
PLAY.** Field alone prices every studio clue the same; obscurity alone makes the composer of the
most popular show a 200-point clue. An absolute scale would put all of a small shared list in
the cheap rows, so a table's twelve shared shows still spread 200 to 1000. A board column is
then a ladder: one clue drawn from each fifth of the column's difficulty range.

**The pack holds two kinds of cast, and the clues keep them apart.** `appearsIn` is the shows
a character is MAIN in; pack-v4's supporting characters (Levi, Kakashi — favourites ≥ 1000,
four per show) arrive under `supportingIn` instead. Both cast clues *say* "main character", so
`castByShow` (which feeds `mainCast` and `voiceActorReverse`'s accept list) reads `appearsIn`
only, and `voiceActorReverse` refuses a subject whose home is not a show they lead. The
`appearsIn` clue asks a lead "which show is X a main character in" and a character who is
supporting everywhere "which show is X from", accepting every show they are in. A
character's `home` is a show they lead when one is in play, otherwise one they support in.
`buildContext` resolves the pool's keys through the pack's `aliases`, so a player whose
profile names a later season still puts the franchise in play.

**pack-v5's outside facts feed two topics.** A **Theme Songs** column (`themeShow` — name
the show from its first opening; `themeArtist` — who performs a named song; `artistReverse` —
name a show this performer sang a theme for) and four more shapes in **Source Material**
(`magazine`, `originalPublisher`, `originalYear`, `magazineReverse`). Text only on purpose:
playing the song is AniTune. Three fairness rules, each with a test:

- `themeShow` accepts every pack show whose theme of the same kind has the same title,
  narrowed to the same performer when the prompt names one ("Believe" is several songs) — but
  a matching theme with **no** performer on record is accepted, not ruled out. It never quotes
  a song named after its own show ("Date A Live", "Mezase Pokémon Master" — 36 themes in v5,
  20 of them the one it would have quoted); `leadTheme` passes over those, matching whole
  words either way round.
- `themeArtist` asks about a solo performer when the show has one (a "FictionJunction & LiSA"
  option among three solo names is a tell), and accepts any one performer or the full credit.
- A manga's publisher and a light novel's imprint are **separate domains** (`publisher`,
  `imprint`): mixed, a player could discard every option of the wrong kind without knowing
  anything. The magazine prompt says "where was it serialized", because Shōnen Jump+ and
  Pixiv are websites, and a source year later than the premiere is never asked.

**Episode Titles** (`episodes`, 2026-12-01) reads pack-v6's `episodeTitles` (AniList's
`streamingEpisodes`: up to 8 titles of one season, for the ~63% of pack shows a streaming site
lists). Two shapes, each built once PER title — `candidatesFor` takes a list from a builder — so
the dedupe and `recent.js` rotate through a show's episodes instead of always asking episode 1:
`episodeShow` ("which show has an episode called …", typed or choice, accepting every pack show
with the same title) and `episodeReal` ("which of these is an episode of X", `choiceOnly` per
clue, wrong options from other shows' titles by `episodeDistractors`). Decisions:

- **Names are blanked, never skipped** (the user's call): any 3+ letter word of the show's title
  or of a pack cast member's name (main or supporting) becomes `___` — "___ the Slayer".
  `PLAIN_WORDS` are never blanked ("The", "World"), and `blankTitle` refuses a title with
  nothing left to say ("Enter: ___ ___!"). Decoys are blanked by their OWN show's names, so a
  blank is never a tell. The reveal prints the title whole (`detail`). The pack's cast is only
  the leads and best-known supporting characters, so a minor name can still show (Zabuza).
  A name also stands for its short spelling ("Ootani" blanks "Ōtani", "Chii" blanks "Chi":
  AniList writes long vowels out, Crunchyroll mostly does not), "'s" is stemmed, a contraction
  is one word ("Don't" keeps its "Don"), and plurals are not stemmed (they caught Konosuba's
  "Blessings"). An episode named after its own show, or its subtitle, is never asked.
- **Every usable title was read once, by hand** (2026-12-02, about 3,150). What the code could
  not fix (numbers-only lists, arc prefixes, leads' nicknames) is in `facts/overrides.json`;
  a place or term from the show's world ("Totsuki", "Sharingan") stays, as fan knowledge.
- **A title 3+ shows share is never asked or offered** (`GENERIC_EPISODE_SHOWS`): "Beginnings"
  is a category, and as a decoy it might be a real episode of an unsampled season.
- Priced just above Theme Songs (`episodeReal` 0.35, `episodeShow` 0.4), not `hard`, and
  spoilers are allowed under the Famous Lines policy.

**Looks** (`looks`, 2026-12-02) reads pack-v7's character `looks` (DeepGHS, hair and eye
colours and glasses, about a quarter of the pack's characters; `.claude/rules/fact-packs.md`).
Three shapes, all per character:

- `hairColour` / `eyeColour` ("What colour hair does X from “Show” have?"), typed or choice.
  `kind` is `hair`/`eyes`, whose fold (`FOLDS`, `shared/utils/looks.js`'s `colourKey`) takes
  "blond", "Gray", "golden"; "silver" passes for white or grey hair. A trait can hold two
  colours and either counts (Caden's call): the answer names the first, `alsoAccepted` the
  second. Wrong options (`colourDistractors`) are the trait's other colours less every one
  NEAR a listed colour (`looks.js`'s pairs: white/grey, red/pink, blue/aqua…), so "Grey" is
  never the wrong answer to Frieren's white hair.
- `lookWho` ("Which of these characters has pink hair?" / "…wears glasses?", glasses when the
  character wears them), `choiceOnly` per clue. Its wrong options (`lookDistractors`) are
  characters KNOWN to look otherwise — hair on record and not near the colour, or a record
  without glasses — the table's shows first; an unrecorded character is never one.
- Priced with the cast topics (`hairColour` 0.1, `lookWho` 0.15, `eyeColour` 0.35).

**Casual topics, and the hard ones off by default** (2026-11-03: the credits topics were too
hard for casual fans). TOPICS is listed easiest first, and four topics ask what a viewer knows
from WATCHING rather than from the end roll:

- **The Squad** (`squad`): name the show from its three best-known leads, accepting every pack
  show they all lead. A lead sharing a 3+ letter word with the title ("Naruto Uzumaki", "Haruhi
  Suzumiya", "Frieren") is skipped (`nameInTitle`) — it would answer the clue in the asking.
- **Name That Character** (`portraits`): a portrait, name them or their show. The pack has no
  images, so the pictures are the PLAYERS' own (`utils/portraits.js`, from every seated list,
  keyed by the pack's character fold, `https` only) — the topic is as wide as the table's lists
  and empty with none. Neither the prompt nor the `<img>` alt ever names the character.
  `image` survives `normalizeClue`.
- **Which Came First?** (`firsts`) and **Fan Favourites** (`favourites`): four shows, one clearly
  the most of something (`COMPARE`: earliest/latest premiere year, highest averageScore, most
  popular). "Clearly" is a margin (`trails`): a year, 3 score points, 1.25× members — two shows
  of one year or a 1-point score gap is a coin toss. Their options ARE the question, so they are
  **`choiceOnly`**: `dealableTopics` leaves them out of a typed deal, `finisher` refuses one that
  arrives anyway, and the card says "multiple choice only" instead of a count. Their wrong
  options come from `compareDistractors` (in `pickWrong`'s order), and `detail`
  carries every option's value for the reveal, best first.

**Famous Lines** (`lines`, 2026-11-09) is the one topic not drawn from the pack. No source the
arcade uses has quotes. Outside ones were looked at (2026-11-10) and not used: AnimeChan's API
(free tier 5 requests an hour, fan-compiled "inspirational" quotes) and the Hugging Face
AnimeQuotes set (10k Japanese lines scraped from AnimeMotivation, no show column) — every line
from either would still need checking, so they save nothing. The checking sources that work:
Wikiquote's anime pages (episode-cited; `Category:Anime` lists which exist — most newer shows
have none), then two independent quote sites agreeing. Fandom's web pages refuse automated reads
(402), but every Fandom wiki's MediaWiki API (`<wiki>.fandom.com/api.php`) answers a script with
its own User-Agent (found 2026-12-09; `scripts/check-lines.js` uses it). So `famousLines.js` is a
hand-curated list (380 lines, 178 shows),
bundled in AniQuiz's lazy chunk rather than shipped beside the pack: it is small, only this game
parses it, and a correction is an ordinary deploy. The file header holds its rules — spoilers
allowed (since 2026-11-10: the user's call, a table is assumed to have finished the anime; it was
"no spoilers" before), only lines spoken in an anime (never manga- or novel-only), only lines
whose wording and speaker are certain, English except where fans quote the Japanese — and `famousLines.test.js` holds every entry to them against the real pack. Every
line was checked (2026-11-09) against Wikiquote's episode-cited pages or several independent
quote sources: close matches were corrected to the sourced wording ("Unlimited Void", not
"Infinite Void"), lines no source has were removed ("Anya likes peanuts" is a fan meme), a
speaker the sources disagree on was dropped rather than guessed ("What's 1000 minus 7?" is
both Yamori's and Kaneki's). Lines left out as spoilers then (Ai's "lies are love", Rengoku's
"keep your heart burning") came back when spoilers were allowed.
Frieza's "this isn't even my final form" never went in: he never says it.
Since 2026-11-10 the bar is looser (the user's call: the topic needs lines for a lot of shows to
work): where sources disagree, the most credible one's wording goes in, and a line only fan quote
sites carry goes in as fans word it. The lines added that way (commits "fifth batch" through "eighth batch") are
the ones to revisit first if better sources turn up.

**The subtitle archive settles wording** (2026-11-10). SubArchivist (`subs.yakuaru.com`, robots.txt
allows all) holds whole-series subtitle text, mostly Crunchyroll's, with speakers. Every line added
since then is in it word for word, and it caught invented fan quotes such as Nao's "I'm not
jealous, I'm just territorial". Its absence is not proof: it is one translation, so a famous dub
line (Attack on Titan's "grim reminder") stays.

**`scripts/check-lines.js` checks every line, and `src` records the result** (2026-12-08, the
user's call: an unconfirmed line is kept and marked, never dropped). Three sources, in order:
SubArchivist (each series downloaded once as plain text, `/books/<slug>/export/plaintext`, and
searched locally; its own search takes 7–11 s a query and misses wrapped lines; a long-runner's
whole-book export answers 500, so One Piece, Gintama and Conan go a chapter at a time; book titles
that fold differently are in `BOOK_ALIASES`), then Wikiquote (MediaWiki API phrase search, the
page must be the show's), then OpenSubtitles (the user's own free account from environment
variables, about 20 downloads a day, only where `OPENSUBS_TARGETS` (films) and `OPENSUBS_LINES`
(one line's episode) point: a guessed episode wastes a download). Per source a line is `exact`, `close` (the words around the blank
match and the ending differs: `found` is what the source says), `decoy` (the source's ending IS
a decoy), `similar` (another translation), `absent` or `no-show`. It reports a speaker who is
not `by` (a shortened label such as "Ar" or "Kage" counts as the same person). Results and
cache live in `.lines-cache/`; `--offline` re-reads them, `--list <verdict>` prints the lines,
`--write` moves an `unchecked`/`quotesites` line to the source that now confirms it.
The first pass (2026-12-08): 148 lines `subs`, 63 `wikiquote`, 103 `quotesites` (in the list
before the looser bar, no machine source; mostly dub wordings and older translations), 116
`unchecked` (looser-bar lines no source has). 159 of those 219 are from shows SubArchivist
lacks (Bleach, Cowboy Bebop, Code Geass, JoJo, most Ghibli films; Wikiquote covers some of their
lines but not these); the 40 that are `absent` from a show it has are mostly dub wordings
("Believe it!", "grim reminder"). 23 lines were reworded to the subtitles, keeping the old wording as an `alt`
("Be proud. You were strong", alt "You are strong"); one decoy was a real continuation and
was replaced (Fire Force's "Ashes", the prayer's next words); three speakers came off (To
Your Eternity's two lines are the unnamed boy of episode 1, not Fushi; Heiter says "what
Himmel the Hero would've done" before Frieren does). Not used, and why: OPUS's OpenSubtitles
corpus (unreachable, tens of GB), the kitsunekko mirror and Jimaku (Japanese only), the Hugging
Face AnimeSubs and Anim400K sets (gated).

**A fourth source, each show's Fandom wiki** (2026-12-09), runs after Wikiquote for lines still
unconfirmed: the wiki's API phrase search, then the matched pages read for what they present as
SPOKEN — quote templates, "Name: line" rows, transcripts, quoted stretches of prose — never a
plot summary's paraphrase, and never a manga chapter, game, character-song, gallery, poll or arc
page (`NOT_ANIME_PAGE`/`NOT_ANIME_CATEGORY`: the first run matched all of those). A line of four
words or fewer counts only as the start of a quote. The wiki per show is hand-kept
(`FANDOM_WIKIS`, each confirmed by its siteinfo): Fandom's cross-wiki search is behind
Cloudflare, Wikidata's Fandom ID is on almost no anime, and guessing by first word found "Demon
Wiki". It confirmed 33 lines, gives the episode page for most (which an OpenSubtitles episode
check needs), and caught a speaker: "You can't change the world without getting your hands
dirty" is Diethard's, not Lelouch's.

**Sub and dub both count, and a table can leave unconfirmed lines out** (the user's calls,
2026-12-09). A line can carry `ver` ('sub'/'dub', when the source says: SubArchivist is always
the sub, an "English Dub Transcript" page the dub) and an `other` — the other translation's
wording, `{ line, ver, src, decoys? }`, only when a source confirms it. The clue shows `line`
(the better-known wording) and accepts `other`'s ending like an `alt`. Prefs'
`unconfirmedLines` (default on; "Unconfirmed famous lines", folded under Categories) decides
whether `quotesites`/`unchecked` lines are dealt: off, `famousLinesFor` keeps confirmed lines,
deals a line whose `other` is confirmed in that wording (keeping the line's subject, so
`recent.js` still knows it), and drops the rest. It reaches `buildDeal` and `usePoolReport`,
never room state. After this pass: 250 lines over 126 of 200 shows with the setting off.

**OpenSubtitles' first run** (2026-12-09, the user's own account, 12 downloads): the 12 pinned
films. 6 lines confirmed word for word; Grave of the Fireflies' "September 21st" became the
file's "September 21"; two sub wordings went in as `other` (Mononoke's "Even cut off, a wolf's
head can still bite", 5 Centimeters' "It's five centimeters per second"). Some files are poor
(Your Name's reads "mlusubi", Garden of Words' "Perhaps rain come"), so a miss in one file is not
evidence against a line. `--offline` re-checks need no account: the cache keys carry no key.
Totals: 250 lines confirmed and 7 more dealt in a confirmed `other` wording, so 257 lines over 129
shows with the setting off.

**The second pass** (2026-12-09). Three findings changed the checker:

- **Read the show's own pages, not only search them.** A harvest of what the sources quote
  (`--harvest`, `.lines-cache/harvest.md`) found lines already in the list sitting word for word
  on the show's Wikiquote page or the speaker's Fandom page, which the phrase search had missed
  (Darker than Black's "Contractors are liars", Aomine's "The only one who can beat me is me").
  The Wikiquote stage now also reads the show's page by title, and the Fandom stage the
  speaker's page and its `/Quotes`. Wikiquote also types "ǃ" (a letter) for "!", now folded.
- **The harvest itself yields little.** For most of the 71 shows with no confirmed line the
  wikis quote other things (manga-only lines, ability lists, trivia), so new lines from it are
  not worth a person's time; it is kept as a tool.
- **OpenSubtitles episodes** (`OPENSUBS_LINES`, one line pinned to an episode or a film's dub).
  The first episode run wasted most downloads: a fan-sub file was taken over "EN_Dubtitles", and
  the site's own episode numbers are sometimes wrong (an OVA filed as S1E2, a season-5 file as
  S1E5). Now a dub target downloads only a file that looks like the dub (a name with "dub",
  Funimation or CC, or a hearing-impaired file, which is transcribed from the audio), a release
  name that names another episode or a special is skipped, a file that misses is remembered
  (`opensubs-tried.json`) and the next run takes the next one (three a line), and a line another
  source settled spends nothing. Dub wordings found: Roger's "You want my treasure? You can have
  it!", Reiner's "I'm the Armored Titan. He's the Colossal.", Levi's "Give up on your dream and
  charge to your death"; and on Wikiquote, Ed's "There's no such thing as a painless lesson" and
  Kamina's "Believe in the Kamina who believes in you" (all `other`).
- Four lines were reworded to their source (Kaneki's "If, for argument's sake…", Eiji's "die
  anyways", Vivy's "with songs", Adam's "Does anyone need a reason…").

After it: 272 lines confirmed in their own wording, 283 lines over 140 shows with the setting
off. The next day's run (2026-12-10, 6 downloads) confirmed Spirited Away's "Once you've met
someone…" from its dub and found no file it trusted for the TV episodes: no file of those
episodes reads as the dub, and the ones that did were mislabelled (a later season's CC filed as
MHA 1x05, Steel Ball Run as JoJo 1x01). Those pins now name one plain file each (a Netflix or
Amazon retail rip; for "grim reminder", the 2013 HorribleSubs rip of Crunchyroll's first
simulcast). 273 confirmed, 284 lines over 140 shows with the setting off.
Those pinned files (11 downloads) gave three: Tokyo Ghoul's line now reads the Netflix file's
"What's a thousand minus seven?", JoJo's dub "You thought your first kiss would be JoJo but it
was I, Dio" and Madoka's sub "Form a contract with me…" went in as `other`. The rest missed:
Naruto's dub episode 1 says "Believe it!" only after other words, "Pikachu, I choose you" and
"Prepare for trouble" are not in the files of episodes 1 and 2, Netflix's "One-Punch Man 1x02"
is episode 3, and the 2013 Attack on Titan file has no opening narration. 274 confirmed, 287
lines over 140 shows with the setting off. One line at a time stops here: what is left needs
a source that is not one file per guess.

**A fifth source, Springfield! Springfield!'s scripts** (`scripts`, 2026-12-10): English episode
and film scripts taken from subtitle files, whole series per show and no limit, so it works the
way SubArchivist does (each series read once, searched locally). Its text is whichever English
track the uploader had, sometimes the dub's; it names no speaker, so it confirms wording only.
The pack show → site slug map is hand-read (`SS_SLUGS`: its search returns every title sharing a
word, and live-action remakes sit beside the anime). It runs only for lines nothing else
confirmed, and comes last in `SOURCES` so an OpenSubtitles confirmation keeps its name. First
run: 20 lines word for word, 14 more reworded to its wording where it was the same line in
another translation (Hisoka's "Bungee Gum possesses…", Makishima's "I wonder just what sort of
criteria…", Ai's "Lies are the ultimate form of love"); its 16 `similar` hits were not read.
Lessons, for the next source: a WHOLE-SERIES source pays for itself in one run, and one file per
guessed episode does not. 308 confirmed, 317 lines over 155 shows with the setting off.

**The transcript-first pass** (2026-12-10, the user's call: stop adding sources, take the words
FROM them). What five sources left unconfirmed (122 lines) was mostly a remembered paraphrase,
and a paraphrase never matches however many sources are added. So `--resource` prints, for each
unconfirmed line, the three stretches of the show's whole-series transcripts (SubArchivist and
Springfield) nearest to it (`.lines-cache/resource.md`), and a reader takes the source's own
words when a stretch is the same moment. `--grep <regex> --show X` finds the spelling a phrase
search misses ("El Psy Congroo"). The ordinary check then proves each rewrite `exact`, so the
reading is judgement and the wording is never anyone's memory. The user's calls: Claude reads
and the user skims (`.lines-cache/resource-review.md`, one row a change); a line whose show HAS
a transcript and nothing near it is dropped. A line kept despite no match: no transcript for the
show (29), a romaji line an English transcript cannot hold ("Ki ni narimasu", "Za Warudo"), a
line already dealt in a confirmed `other`, and Meruem's line, which the script interrupts
("Will you call me… Yes?… by my name"). Result: 44 rewritten (43 confirmed word for word, one
new `other`: the grim reminder's script wording), 32 dropped, 47 left unconfirmed; 398 lines over
192 shows. Two checker fixes came out of it: a cue repeating the cue before it is an echo and
is skipped (Saitama's "One hundred push-ups!" ×3 had split the line), and `--write` adds
`ver: 'sub'` with `src: 'subs'`.
New lines from the transcripts (`--mine`, `.lines-cache/mine.md`): the catchphrase signal (a
sentence said alone in 3+ episodes) and the title signal (an episode named after a spoken line)
turned up only songs, title cards and then ordinary dialogue, and 40 of the 58 target shows have
no transcript, so nothing went in from them. `--mine wiki` runs the one signal that carries fame,
a Wikiquote quote the transcript holds word for word, over every pack show (316 of 680 have a
transcript; a rerun is quick from the cache). Most of its hits are generic ("What do you
mean?"), so it ranks rather than picks: 8 went in by hand (Death Note's rule, Utena's dueling
chant, Maxwell's "dead Protestant", Crona's "I don't know how to deal with that", Conan on the
detective who lets a culprit die, Urahara, Black☆Star, Lain's mother), each speaker from its
Wikiquote section (the subtitles there carry no labels), all confirmed `exact`. Wikiquote
quotes from scenes the list already holds (Clannad's opening) were skipped. 406 lines over 194
shows. The last way in, Wikiquote and Fandom alone for the most popular shows with no line
(`--harvest --missing 80`, same day), found nothing worth adding: 66 of the 80 have no page
on either wiki, a title search lands on the wrong page ("Orange" is *Orange Is the New Black*,
"Prison School" an essay on prisons, "NANA" one on feminism), and the rest are Fandom prose,
manga-only quotes (Seraph of the End's Guren) or lines nobody would recognise. A show missing
from the list now mostly means no source quotes it, so more coverage would need a new kind of
source, not another pass.
Then the unconfirmed lines were settled (same day, the user's call on Claude's recommendation):
26 dropped, kept only where the wording is a set phrase no paraphrase can drift from — romaji
catchphrases and chants ("Za Warudo", "Aschente", "Tutturu", "Tensa Zangetsu", "Ki ni
narimasu", "kamimashita", "Onii-sama", "Anone"), "I am the bone of my sword" and Pokémon's
two dub catchphrases. 380 lines over 178 shows; `unconfirmedLines` now governs only those 11
(and the lines whose `other` is confirmed). **No per-show cap**: Naruto's 16 lines beside 79
one-line shows looked like crowding, but the deal picks a show before a clue (`drawByShow`,
below), so a big show only adds variety across games — a cap would only lose lines.

**Close wordings get leeway, never a slash** (2026-11-09, at the user's request: they know it
as "Infinite Void", officially "Unlimited Void"). A line's `alt` lists the other sourced
wordings of its ending. The option always shows the official wording alone — "Unlimited Void /
Infinite Void" would be the only option with a slash, which answers the clue by its shape —
and the reveal names the rest under "Also accepted". The alternates are in `accept`, which
also keeps a decoy from ever being one of them. Finishing a line stays multiple choice only
(the user's call: an `alt` list cannot cover every way a person might type an ending). Each line
makes three shapes (`lineFinish`, `lineSpeaker`, `lineShow`) on ONE subject, the line, so a
column never quotes it twice; the show it spends is whichever of its shows (`also`: the same
scene in a remake) is in play. Decisions worth keeping:

- **Finishing a line is multiple choice only, per CLUE** (`choiceOnly` on the clue, not the
  topic): sub and dub word endings differently, so a typed ending would mark people who know the
  line wrong. `candidatesFor(ctx, topic, { choices })` drops those clues BEFORE the dedupe, or a
  line's unaskable ending could win the dedupe over its askable speaker. A typed table still gets
  the topic, and `poolSummary` counts only what it can ask.
- **The wrong endings are hand-written** (`decoys`, three per line), never other lines' endings,
  which would be different sentences and obvious. A decoy that MEANS the ending is a second right
  answer: Ponyo also loves ham, Anya also likes spies, so neither is a decoy.
- **A speaker's wrong options are the show's own pack cast** (main and supporting), never another
  show's — the prompt names the show, so an outsider is the odd one out. Fewer than three and
  the clue is not dealt as multiple choice. That is why `by` is spelt the pack's way
  ("Tanjirou Kamado", "Luffy Monkey"): any other spelling could put the speaker beside
  themselves as a wrong option, and a different romanization among the options is a tell.
  `pack` covers a different NAME (All Might is "Toshinori Yagi" in the pack); `aka` and either
  name order are accepted typed.
- **A line that gives itself away is not asked that way**: a title word in the line blocks
  `lineShow`, the speaker's name blocks both `lineShow` and `lineSpeaker`, and `noShow` marks the
  tells only a person sees ("Pikachu, I choose you!").
- **Priced half by the show's obscurity in the pool and half by the line's own `fame`** (1–3),
  so "King of the Pirates" is cheap even on a table where One Piece is the least-watched show.

The credits topics (`staff`, `music`, `origins`) are flagged **`hard`**, badged "Harder" on the
card, and are `DEFAULT_PREFS.topicsOff` — so a table that never opened the card plays the
watchable ones, while one that ever touched the switches keeps its saved list (mergePrefs).
`clues.test.js` pins the default to the `hard` flags.

**A table can switch whole topics off** (QuizSettings' "Categories" card), never individual
clue shapes — a topic is what a player sees as a column, and seventeen shape switches would be
a wall nobody reads. Three decisions worth keeping:

- **The pref is `topicsOff`, the list switched OFF**, read through `enabledTopics`. Stored the
  other way round, a topic added in a later build would be missing from every saved table's
  board until somebody opened the card. Unknown ids are ignored.
- **It reaches the deal and nothing else.** `buildDeal` passes the enabled topics to
  `dealBoard` / `dealQuiz` (the final draws from them too); room state never sees it, because
  only the host deals and grading reads only the clue. Fewer enabled topics than `categories`
  deals a narrower board, and the card says so before Start rather than surprising anyone.
- **`poolSummary` counts each topic in distinct SUBJECTS, not candidates**, and reports every
  topic marked `enabled`. A column takes one clue per subject, so candidates overstated what a
  topic could fill — a show askable three ways counted three times toward the five-row floor.
  The card shows the count beside switched-off topics too, which is what makes turning one
  back on an informed choice, and flags a topic too thin for a column.

**A deal spreads across shows, and across games, softly.** Every deal was random and still a
handful of shows kept coming back (measured 2026-11-03, 20 boards over a 25-show shared pool,
the real pack: JoJo asked 39 times against an average of 21, one show filling 5 cells of one
board, 22% of wrong options repeating within a board). Three causes, three fixes:

- **A clue spends a SHOW** (`showOf`): its subject, or for a character clue the character's
  show (`show` on the clue — internal to the deal; `normalizeClue` drops it). Character clues
  are built per character, and pack-v5's JoJo has 35 against a median show's 4, so counted by
  subject one big cast filled the voice and cast columns. `drawByShow` picks a show, then a clue
  of it; the quiz's queues are `spreadByShow` (every show once before any twice).
- **`tiers`**, strongest first: show unused this game + clue not dealt lately + show not in the
  last game; show unused + clue unseen; show unused; subject unused + unseen; subject unused;
  anything (the board only — a quiz never repeats a subject). A fresh show outranks an unseen
  clue because the same show three times in one sitting is the louder repeat. Every tier ends
  in what the deal did before, so a pool that dealt then deals now. `ladder` works on a copy of
  the spread state, committed only when the column fills.
- **`recent.js` remembers what this device dealt** (`aniquiz_recent`, not in `PRESERVED_KEYS`):
  three games of clue ids, the LAST game's shows only — a 26-clue board on a 20-show list spends
  nearly every show, so a longer show memory would empty the top tier every time.
  `dedupeBySubject` keeps an unseen clue per subject when there is one, or the tiers would
  never see it. Only the dealer remembers (online, the host); nothing reaches room state.
- **Wrong options come from shows the table knows** (`pickWrong`, one order for every kind): shows in
  play that somebody who has the answer's show also has, then the shows in play, then any other show
  on a list (`lists`, from `utils/pool.js`'s `listsOf`), then the pack, best-known first. In each, the
  least-shown names go first (`ctx.shownOptions` counts). It used to reach into the pack BEFORE
  repeating a name, so on a 25-show list a third of the clues that name a show or character offered
  one known answer and three strangers (62% on 12 shows); now about 5%, Caden's choice
  (2026-12-28). What is left is comparisons whose answer beats almost nothing on the list.
  Character and voice-actor options are sampled show first (`localGroups`), for the big-cast reason.

After: 1–2 cells per show a board, 1% of clues repeated from the last three games; a whole-pack board deals in ~70ms.

**Options are built only for clues actually dealt.** Building them for every candidate (~10k
over the whole pack) took a deal twenty seconds; the reverse-clue lookups are bucketed once per
pack (`lookups`, memoized on the index object) for the same reason.

**`deal` and `game` are separate, AniTune's `round`/`game` split.** The deal (thirty clues with
their accept lists and options) is written once; every answer is a transaction on `game`
alone, so those writes stay small. Every rule therefore takes the deal as an argument.

**One player answers each clue: whoever's turn it is** (changed 2026-11-03 at the user's
request; it was "everyone answers every clue privately, a miss is free"). On the board the turn
picks a cell and answers it; in a quiz each question goes to the next seat. Both set the clue's
`solo` — the field the Daily Double always used — so every gate that waited on one player for a
Daily Double (`requiredIds`, `settleIfComplete`'s departed-solo reveal) now covers every clue
with no new code path. Everyone else watches: online they see the clue, clock and a read-only
`OptionsList`; locally the clue is answered in front of the table, so only the final still uses
`Handoff`. **The turn rotates whatever happened** — "keep picking while you're right" would let
one strong player run the board.

**A miss costs the clue's value**, and a pass and a blank at the clock are misses: the player
took the clue, so sitting it out is never the safe play. Scores go below zero. The old rule had
no penalty because with everyone answering at once a penalty mostly punished guessing; with one
answerer that argument is gone. `riskLine` (roundText.js) prints the stakes under every clue,
because "Pass costs points" is the one rule nobody would guess. A clue whose player LEFT reveals
uncharged (`revealNow`): walking away is not letting the clock run out. Online the host's
"Reveal now" shows as soon as an untimed clue is somebody else's, the AFK escape.

The Daily Double never sits in the top row (a wager on the easiest clue is free money), and
its stake floors at `DD_FLOOR` so a player on zero (or below) can still make it a swing. **The
final is everyone's, privately** — each wagers up to their score (0 when at or below zero, and
they still answer) — and waits only on players who wagered on it.

**The answer key is in `state/`, and that is a stated concession.** Neither read-gated node
fits: `secrets/` and `assignments/` both hide a value from SOME players, and this one is hidden
from all of them until the reveal. AniTune's round has the same property for the same reason.
Fixing it means a grader nobody can see, which is a server. The screens never render an
answer before its reveal.

**Pools are a `Select`, not `sharedOnly`:** `shared` (default), `anyList`, or `everything`. The
last needs no list at all, which makes AniQuiz the third game playable before an import.
`utils/pool.js` wraps `anirank/utils/deck.js` for `wavelength/utils/cards.js`'s reason —
a deck card's id IS `franchiseTitleKey`, the fold the pack is keyed on. The setup line says
"12 of 40 shows have facts" because the pack covers a few hundred popular shows, and without
the first number a long shared list that is mostly absent looks like the game ignoring it.

**Local play has no shared clock:** every rule is called with `now = null`, and `LocalClock`
starts when the clue is in front of its player — as it opens, or after the final's handoff
(AniTune's `beginEntry` rule). Online runs AniWave's two clocks: the displayed one drains to the real
deadline, and a second offset by `REVEAL_GRACE_MS` gates `expireClue`, so an answer sent in the
last instant lands before the clue closes on it. Local play is not resumable; the Hub button
says so rather than pretending.

The local "Say it out loud" option (`localAnswers`, `rules.selfReport`) was removed with the
turn change: with one answerer there is nothing to hide and nothing to pass round.
`mergePrefs` drops the stale key from saved prefs.

A fresh board lands a column at a time and the final's reveal is staged row by row
(`useStagger`), each over complete markup, so the bots and a quick pick are never held up.

`AniQuizGame.test.jsx` plays whole games through the real screens against the real pack — a
solo quiz with no list, a full board through both wagers, two players taking typed questions in
turn with no handoff. Red is AniQuiz's accent as hub identity only: in-game, red still means wrong,
and the primary actions stay pink.
