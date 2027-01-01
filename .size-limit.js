// The hub's startup budget: everything the page downloads before the menu can
// paint, compressed. `npm run size` (after `npm run build`), and CI.
//
// The files are read out of the built index.html rather than named here: the
// entry script, EVERY chunk it modulepreloads, and the stylesheet. A fixed list
// (`index-*.js` plus the Rolldown runtime) was this file until 2026-11-16, when
// loading the record page on demand made Rolldown lift three modules the
// entry shares with it into chunks of their own — `ui`, `character`,
// `Portrait`, all preloaded, all still startup — and the old list reported
// 94 kB for a page that really cost 116.6. A check that names chunks goes
// quiet the day the bundler renames them; index.html is the bundler's own
// answer to "what loads first".
//
// The limits are an alarm, not a target (Caden, 2027-01-01). They are there to catch a
// whole game or Firebase landing in startup, and are set about 10% above what the page
// weighs, because 10 kB is about 0.05s on a slow phone and squeezing under a tight limit
// cost more work than that. What to do when one fails is in the root CLAUDE.md, "Hub and
// game registration". Log every raise here.
//
// Brotli, because that is what Hosting sends. Until 2027-01-01 this counted gzip:
//   script  120 kB; 105 from 2026-12-06, when the profile screens and footer dialogs moved
//           to hub/onDemand.js. Now 100 in Brotli, for 91 (React is 58 of it).
//   styles  15 kB; 17 from 2026-12-31, for the tablet and big-monitor layouts. Now 15 in
//           Brotli, for 13.7.
//   page    new: index.html carries the import map (vite.config.js), a line per chunk.
import { readFileSync } from 'node:fs';

let html;
try {
  html = readFileSync(new URL('./dist/index.html', import.meta.url), 'utf8');
} catch {
  throw new Error('No dist/index.html — run `npm run build` before `npm run size`.');
}

// Same-origin files only, as index.html writes them ("/assets/x.js").
const tagged = (tag, rel) => [...html.matchAll(new RegExp(`<${tag} [^>]*>`, 'g'))]
  .map(([el]) => el)
  .filter((el) => !rel || new RegExp(`rel="${rel}"`).test(el))
  .map((el) => /(?:src|href)="\/([^"]+)"/.exec(el)?.[1])
  .filter(Boolean)
  .map((file) => `dist/${file}`);

const scripts = [...tagged('script'), ...tagged('link', 'modulepreload')];
const styles = tagged('link', 'stylesheet');
if (!scripts.length || !styles.length) {
  throw new Error('dist/index.html names no startup script or stylesheet — has its shape changed?');
}
// Without the map every update sends returning players nearly all the code again, and
// nothing else would say so if a Vite update dropped it (vite.config.js, chunkImportMap).
if (!html.includes('type="importmap"')) {
  throw new Error('dist/index.html has no import map — is chunkImportMap still on in vite.config.js?');
}

export default [
  { name: 'Hub startup script', path: scripts, brotli: true, limit: '100 kB' },
  { name: 'Hub startup styles', path: styles, brotli: true, limit: '15 kB' },
  { name: 'Hub page', path: 'dist/index.html', brotli: true, limit: '6 kB' },
];
