// Part of credits.js, in a file of its own because the start screen and the wall draw these: the
// rest of the credits would come into the startup bundle with them.
//
// The prints. Met Open Access objects, each confirmed `isPublicDomain: true` on
// its API record (collectionapi.metmuseum.org/public/collection/v1/objects/<id>).
// Processing, in a scratch Pillow script: trim ~1.5% of mount off each edge,
// grayscale, a 1.2px blur to drop the scanned paper fibre (it was most of the
// bytes and none of the picture), autocontrast, a light unsharp, then WebP.
// 2026-12-29: each made 1000px wide and re-encoded (sharp, WebP quality
// 40), 530 KB to 217 KB for the three. They are in every new phone's offline download,
// and are only seen when there are no covers to hang.
// The colour on screen is never in the file: PosterWall multiplies a print over
// the brand gradient, for a player with no list to hang on the wall instead.
//
// A derived file, not an entry here because it credits nothing new:
// public/og-logo.jpg, the link preview, is the title screen's words beside eight
// real menu tiles at 1200×630 (Playwright, from a scratch page). It is the one
// shipped file with studio art in it (Caden, 2026-12-26: the Great Wave made the
// site look like something else), so it must go before any monetizing.
// Redo it by hand if the title screen or the logo changes, under a new file name.
export const ART = {
  wave: {
    src: '/art/great-wave.webp',
    title: 'Under the Wave off Kanagawa (The Great Wave)',
    artist: 'Katsushika Hokusai',
    date: 'ca. 1830–32',
    source: 'The Metropolitan Museum of Art',
    url: 'https://www.metmuseum.org/art/collection/search/45434',
    licence: 'Public domain (CC0)',
  },
  rooftop: {
    src: '/art/horyukaku.webp',
    title: 'The Hōryūkaku, from Hakkenden (Tale of Eight Dogs)',
    artist: 'Utagawa Kuniyoshi',
    date: '1840',
    source: 'The Metropolitan Museum of Art',
    url: 'https://www.metmuseum.org/art/collection/search/893332',
    licence: 'Public domain (CC0)',
  },
  shower: {
    src: '/art/shono-shower.webp',
    title: 'Sudden Shower at Shōno, from the Fifty-three Stations of the Tōkaidō',
    artist: 'Utagawa Hiroshige',
    date: '1834–35',
    source: 'The Metropolitan Museum of Art',
    url: 'https://www.metmuseum.org/art/collection/search/36521',
    licence: 'Public domain (CC0)',
  },
};
