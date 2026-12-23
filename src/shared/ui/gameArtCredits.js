// Who made the print behind each game (gameArt.js), in credits.js's shape. Apart
// from it because gameArt.js is in the hub's startup bundle and none of this
// needs to be: only the Credits dialog, which loads on demand, and the test read
// it. Same rule as every other asset: Met Open Access, `isPublicDomain: true` on
// the object's API record, all sixteen checked 2026-12-22.
//
// The Met's old /v1/search is retired (2026-10-01): search with
// collectionapi.metmuseum.org/public/collection/v1.1/search?q=…&departmentId=6,
// then /v1/objects/<id> as before. That record's `primaryImage` is the scan.
//
// Processing, in a scratch Pillow script: crop off the mount, greyscale, resize to
// 1200px tall (900–1000 for the wide ones, 1300 for the ducks), a 0.9px blur to drop
// the paper fibre, autocontrast, a gamma lift of 1.2–1.7 on the darker prints (a
// night sky multiplied over the sun disc hides it), a light unsharp, WebP at 56.
// Two are a detail rather than the sheet, being too busy to read whole: AniTurf's
// is the left two thirds and AniDodge's the right two thirds.
const met = (id, title, artist, date) => ({
  title,
  artist,
  date,
  source: 'The Metropolitan Museum of Art',
  url: `https://www.metmuseum.org/art/collection/search/${id}`,
  licence: 'Public domain (CC0)',
});

export const GAME_ART_CREDITS = {
  aniguess: met(37358, 'Kabuki Actor Ōtani Oniji III as Yakko Edobei', 'Tōshūsai Sharaku', '1794'),
  anitune: met(55028, 'A Geisha with a Shamisen', 'Kitagawa Kikumaro', 'ca. 1815'),
  anirank: met(931213, 'Sumo Wrestlers Kagamiiwa Hamanosuke and Koyanagi Tsunekichi, with Judge and Referee', 'Utagawa Kuniyoshi', '1847–52'),
  anifake: met(45282, 'Scene from a Ghost Story: The Okazaki Cat Demon', 'Utagawa Kuniyoshi', 'ca. 1850'),
  aniwave: met(54323, 'Tamamo no Mae and the Archer Miura Kuranosuke', 'Yashima Gakutei', '1835'),
  anitag: met(54118, 'Two Women Looking in Mirrors', 'Kubo Shunman', '19th century'),
  aniquiz: met(37365, 'Shinozuka Uraemon Reading the Prologue at the Miyakoza Theater', 'Tōshūsai Sharaku', '1794'),
  aniturf: met(893323, 'The Fourth Battle at Kawanakajima', 'Utagawa Yoshitsuna', 'ca. 1847–52'),
  anipeek: met(54702, 'Young Nobleman Looking Inside of a House', 'Kubo Shunman', '19th century'),
  aniout: met(45023, 'Mallard Ducks and Snow-covered Reeds', 'Utagawa Hiroshige', 'ca. 1843'),
  aniname: met(55025, 'Yōrō Waterfall in Mino Province, from A Tour of Waterfalls in Various Provinces', 'Katsushika Hokusai', 'ca. 1827'),
  anichain: met(53700, 'Yahagi Bridge at Okazaki on the Tōkaidō, from Remarkable Views of Bridges', 'Katsushika Hokusai', 'ca. 1834'),
  anidraft: met(42564, 'A Young Woman and Man Playing Shōgi', 'Suzuki Harunobu', 'ca. 1767–69'),
  aniframe: met(55433, 'Sudden Shower over Shin-Ōhashi Bridge and Atake, from One Hundred Famous Views of Edo', 'Utagawa Hiroshige', '1857'),
  anisketch: met(57804, 'Random Sketches by Hokusai, Volumes 1 to 11', 'Katsushika Hokusai', 'undated'),
  anidodge: met(45281, 'Recovering the Stolen Jewel from the Palace of the Dragon King', 'Utagawa Kuniyoshi', '1853'),
};
