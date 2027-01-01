// Search Openverse for art AniArcade may use, and lay the results out as one numbered picture.
//   node .claude/skills/find-art/search.mjs "anime girl" --out <folder> [--licence cc0] [--page 2] [--source wikimedia] [--kind photograph]
// Writes sheet.png (the numbered contact sheet) and results.json (artist, licence, source page) to <folder>.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';

// The two licences Caden approved (2026-12-31). Everything else is refused, not warned about:
// BY-SA would bind the edited picture, NC and ND rule out money or editing.
const ALLOWED = ['cc0', 'by'];
// What Openverse gives a caller with no account; asking for more is an error.
const PAGE_SIZE = 20;
const COLUMNS = 5, CELL = 260, LABEL = 34;
// Generic on purpose: no name, project or address goes to an outside service.
const HEADERS = { 'User-Agent': 'art-search/1.0' };

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    licence: { type: 'string', default: ALLOWED.join(',') },
    page: { type: 'string', default: '1' },
    source: { type: 'string' },
    // illustration, photograph or digitized_artwork. Off by default: many works carry no category.
    kind: { type: 'string' },
  },
});
const query = positionals.join(' ').trim();
const licences = values.licence.split(',');
const refuse = (why) => { console.error(why); process.exit(1); };
if (!query || !values.out) refuse('Usage: search.mjs "<words>" --out <folder>');
if (!licences.every((l) => ALLOWED.includes(l))) refuse(`Only these licences are allowed: ${ALLOWED.join(', ')}`);

const params = new URLSearchParams({ q: query, license: licences.join(','), page: values.page, page_size: String(PAGE_SIZE) });
if (values.source) params.set('source', values.source);
if (values.kind) params.set('category', values.kind);
const res = await fetch(`https://api.openverse.org/v1/images/?${params}`, { headers: HEADERS, signal: AbortSignal.timeout(30_000) });
if (!res.ok) refuse(`Openverse answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
const body = await res.json();

// Titles and names are strangers' text: one line, printable, short.
const clean = (s) => String(s ?? '').replace(/[^\p{L}\p{N}\p{P}\p{S} ]+/gu, ' ').trim().slice(0, 80);
const results = body.results.filter((r) => licences.includes(r.license)).map((r, i) => ({
  n: i + 1,
  title: clean(r.title) || '(untitled)',
  artist: clean(r.creator) || '(not given)',
  licence: r.license === 'cc0' ? 'CC0' : `CC BY ${r.license_version}`,
  licenceUrl: r.license_url,
  source: r.source,
  page: r.foreign_landing_url,
  file: r.url,
  width: r.width,
  height: r.height,
  thumbnail: r.thumbnail,
}));
if (!results.length) refuse('Nothing found. Try plainer words, or another --source.');

const out = resolve(values.out);
await mkdir(out, { recursive: true });
await writeFile(join(out, 'results.json'), JSON.stringify(results, null, 2));

// Openverse's own thumbnails fail for everything on Wikimedia (424, 2026-12-31), so those come from
// Wikimedia, at a width it already keeps.
async function thumbnail(r) {
  const url = r.source === 'wikimedia'
    ? `https://commons.wikimedia.org/w/thumb.php?w=330&f=${encodeURIComponent(decodeURIComponent(new URL(r.file).pathname.split('/').pop()))}`
    : r.thumbnail;
  const t = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(20_000) });
  if (!t.ok) throw new Error(`status ${t.status}`);
  return Buffer.from(await t.arrayBuffer());
}

const tiles = await Promise.all(results.map(async (r, i) => {
  const left = (i % COLUMNS) * CELL, top = Math.floor(i / COLUMNS) * (CELL + LABEL);
  const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CELL}" height="${LABEL}"><text x="8" y="24" font-family="sans-serif" font-size="20" font-weight="bold">${r.n}  ${r.licence}</text></svg>`);
  const tile = [{ input: label, left, top }];
  try {
    const input = await sharp(await thumbnail(r)).resize(CELL - 12, CELL - 12, { fit: 'contain', background: '#ddd' }).png().toBuffer();
    tile.push({ input, left: left + 6, top: top + LABEL });
  } catch (e) {
    // A dead picture leaves its square empty, so the numbers still match the list.
    console.error(`${r.n}: no thumbnail (${e.message})`);
  }
  return tile;
}));
await sharp({ create: { width: COLUMNS * CELL, height: Math.ceil(results.length / COLUMNS) * (CELL + LABEL), channels: 3, background: '#fff' } })
  .composite(tiles.flat()).png().toFile(join(out, 'sheet.png'));

for (const r of results) console.log(`${r.n}. ${r.title} | ${r.artist} | ${r.licence} | ${r.width}x${r.height} | ${r.page}`);
console.log(`\n${results.length} of ${body.result_count} shown. Sheet: ${join(out, 'sheet.png')}`);
