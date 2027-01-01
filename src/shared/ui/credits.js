// Where every piece of artwork, sound and type in the app came from, and what
// was done to it. Two jobs: it feeds the Credits dialog on the hub and the line
// under the title screen, and it is the reproduction record — there is no
// generator script for these files, because each was processed exactly once, so
// this is how somebody re-fetches a print or swaps a sound without guessing.
//
// The licence matters more than the credit. Every entry here is public domain
// (CC0) or OFL, and the art direction was chosen around that: real prints, not
// generated imagery, at no cost and with no attribution strings that could be
// got wrong. Keep it that way — a new asset whose licence is not one of these
// two needs a decision, not just a line here.
//
// The hub tiles are NOT in this file because they are not assets: they are
// portraits from each player's own imported list (hub/tileCharacters.js),
// loaded from AniList the same way every in-game Avatar already is. Nothing of
// theirs ships with the app.

// The prints are in prints.js.
export { ART } from './prints';

// The logo: "pl4 concept.png" (2000×3000) from FALLiNG_AiR's 2021 character pack, drawn
// by hand and CC0. Caden's pick (2026-12-31), who wants no generated art here. Nothing is
// redrawn: each icon is a square cut of it over #ffe1ec, with an outline in its own line
// pink (#ff3385) so the pale tile keeps its edge on a white tab. Cuts as left, top, side:
//   logo-192, logo-512, apple-touch-icon   310, 186, 1095   outline 2.5% of the side
//   logo-small-96 (tab, top bar)           470, 315, 825    outline 5%, the face only
//   logo-maskable-512                      190, 66, 1335    no outline: each phone cuts
//                                          its own shape, and the head stays in the safe zone
// apple-touch-icon's corners are filled with the line pink, as iOS rounds it again itself.
//
// Kachi (components/Kachi.jsx) is the same character, large. Every public/kachi/*.webp is made
// by "make kachi 3.cjs" (kept with the originals in Pictures/AniArcade logos/kachi pointing),
// from the pack's 2000x3000 drawings, and nothing in them is generated:
//   the face        wink ← concept   grin ← normal   happy ← happy   worry ← worry   surprise ← surprise
//                   In grin and wink her left eye (as you look at her), its lashes and its brow are
//                   moved toward her nose, 18 and 8 of the drawing's pixels: those two had it further
//                   out than her other faces do. The logo and icons keep it as drawn.
//   title-wink-3    the whole of "pl4 concept" with its long scarf, for the title screen
//   tails-3         her scarf's two long tails, taken out of "pl4 normal" into a picture of their
//                   own that sits behind any pose. They end inside the picture, each in a curl whose edges are
//                   the two hat ribbons of "pl2 concept.png" (same artist, same pack)
//   rest-*-3        her own pose, hands on hips, without the tails
//   side-*-3, up-*-3   THE ARM AND HAND ARE OTHER CHARACTERS' (same artist, same pack), recoloured
//                   to her pink: the long sleeve and cuff are "pl5.png"'s, bent to her shoulder by
//                   moving its edges apart (her own bent arm, turned, looked short and thin), and
//                   the hand is "pl2 concept.png"'s, flipped. Her jacket side and hip lines are
//                   carried on across the hole her lowered arm leaves.
// The eye and the scarf were put together in GIMP; the layered files are in retouched/ beside the script.
// All but title-wink-3 are one crop (2200x1730, from 380 left of the drawing), 814x640, WebP 74.
export const LOGO = {
  src: '/icons/logo-512.png',
  title: 'Visual novel Character Sprite',
  artist: 'FALLiNG_AiR',
  date: '2021',
  source: 'OpenGameArt',
  url: 'https://opengameart.org/content/visual-novel-character-sprite',
  licence: 'Public domain (CC0)',
};

// The sounds: Kenney's "Interface Sounds" 1.0, converted .ogg → mono 96 kbps
// .mp3 with a throwaway ffmpeg. The source file for each published name:
//   tap ← click_001     back ← back_001      select ← select_002
//   start ← confirmation_002   open ← open_001   close ← close_001
//   toggle ← toggle_001
// and the games' own, added with the same tool (picked by length and by pitch
// direction — a rising confirmation for right, a falling error for wrong, the
// pack's lowest-pitched error as the time's-up buzzer):
//   correct ← confirmation_004   wrong ← error_003    yes ← confirmation_001
//   no ← error_008      turn ← question_003    buzz ← bong_001
//   tick ← tick_002     timeup ← error_006     reveal ← maximize_004
//   stamp ← drop_004    unlock ← confirmation_003 (the one confirmation left:
//   a third of a second that finishes high, so it cannot be heard as `correct`)
//
// The animations' sounds (2027-01-01), each picked by Caden by ear from several. All CC0, downloaded
// from OpenGameArt, whose page for each pack says so. Silence trimmed off, the end faded, the loudest
// 50ms brought to one level, then mono 96 kbps .mp3, with a throwaway ffmpeg. "x0.6" is played at that
// speed, so lower and longer:
//   Interface Sounds    ready ← drop_003 x0.6   go ← drop_003 x0.9   blip ← glass_006   hop ← glass_002 x0.6
//   Short Jingles       tada ← jingles_PIZZA10, cut to 0.68s
//   Casino Audio        flip ← card-slide-3, above 7 kHz taken off
//   Swishes             whoosh ← swish-7 x0.25, above 2.6 kHz taken off   home ← the same x0.36, backwards
//   Light Switch        lights ← light_switch_turn_off
//   Neon Lamp           hum ← 0.22s to 2.12s of it, 8 dB up, the last 0.6s faded (from Freesound, which
//                       needs a login; its page says CC0)
//   Chimey UI Sounds    win ← Chime_Load   ding ← Chime_Save, cut to 0.8s
const CC0 = 'Public domain (CC0)';
const oga = (title, artist, page) => ({ title, artist, source: 'OpenGameArt', url: `https://opengameart.org/content/${page}`, licence: CC0 });
export const SOUND_PACKS = [
  { title: 'Interface Sounds', artist: 'Kenney', source: 'kenney.nl', url: 'https://kenney.nl/assets/interface-sounds', licence: CC0 },
  oga('85 Short Music Jingles', 'Kenney', '85-short-music-jingles'),
  oga('54 Casino Sound Effects', 'Kenney', '54-casino-sound-effects-cards-dice-chips'),
  oga('Swishes Sound Pack', 'artisticdude', 'swishes-sound-pack'),
  oga('Light Switch Turn On and Off', 'FunnyDude', 'light-switch-turn-on-and-off-sfx-0'),
  oga('Chimey UI Sounds', 'MouseBYTE', 'chimey-ui-sounds'),
  { title: 'Neon Lamp, Switch On, Hum', artist: 'Kinoton', source: 'Freesound', url: 'https://freesound.org/s/351430/', licence: CC0 },
];

// The background music (services/music.js): five tracks from TAD's "lofi
// Compilation" on OpenGameArt, whose page lists them as CC0 (checked
// 2026-11-29), renamed to kebab case with a version suffix, because
// firebase.json serves /music/ as immutable for a year: a re-encode must ship
// under a NEW name, or a phone that has the old file keeps it. -v1 was the
// download as it came (160–192 kbps stereo, 12.3 MB for the five). -v2
// (2026-12-06) is each re-encoded to 96 kbps CBR stereo MP3, 44.1 kHz, with a
// throwaway ffmpeg (the ffmpeg-static npm build, installed outside the repo):
// 6.2 MB for the five, which halves a new device's music download against
// Spark Hosting's 10 GB a month. Music is most of what a new device costs. The
// source file for each:
//   cat-caffe-v2 ← "Cat caffe_0.mp3"     florist-v2 ← "Florist_0.mp3"
//   oceanside-v2 ← "Oceanside_0.mp3"     rainy-forest-v2 ← "Rainy Forest_0.mp3"
//   countryside-v2 ← "Countryside_0.mp3"
// Mono 96 kbps would halve it again, at the cost of the tracks' stereo width.
const LOFI_COMPILATION = {
  artist: 'TAD',
  source: 'OpenGameArt',
  url: 'https://opengameart.org/content/lofi-compilation',
  licence: 'Public domain (CC0)',
};
export const MUSIC = [
  { src: '/music/cat-caffe-v2.mp3', title: 'Cat caffe', ...LOFI_COMPILATION },
  { src: '/music/florist-v2.mp3', title: 'Florist', ...LOFI_COMPILATION },
  { src: '/music/oceanside-v2.mp3', title: 'Oceanside', ...LOFI_COMPILATION },
  { src: '/music/rainy-forest-v2.mp3', title: 'Rainy Forest', ...LOFI_COMPILATION },
  { src: '/music/countryside-v2.mp3', title: 'Countryside', ...LOFI_COMPILATION },
];

// Outfit is Fontsource's copy of the Google Fonts file, as woff2. Dela Gothic One is a cut — see kanaText.js.
export const FONTS = [
  { title: 'Outfit', artist: 'Rodrigo Fuenzalida and On Brand Investments', licence: 'SIL Open Font License' },
  { title: 'Dela Gothic One', artist: 'artakana', licence: 'SIL Open Font License' },
];
