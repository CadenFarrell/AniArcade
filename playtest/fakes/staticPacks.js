// The site's own generated packs for the jsdom layers, held in memory: the fact
// pack (public/facts/), the cast pack (public/casts/) and AniFrame's stills pack
// (public/stills/). The casts were missing until 2026-12-17: the "Any popular
// show" pool (AniGuess, AniRank) loads them, and without them every seed that
// picked the pool ended on "Couldn't load the popular shows' characters" — the
// first cloud playtest run's two failures. Read once
// before the runs rather than per fetch, so a fetch resolves in a microtask —
// a real disk read would land at an arbitrary point between two bot steps and
// a run would stop being a pure function of its seed.
import { readdir, readFile } from 'node:fs/promises';

const PACKS = ['facts', 'casts', 'stills'];

/** Every file under public/<pack>/, as Map<'<pack>/<path>', Buffer>. */
export async function loadStaticPacks() {
  const files = new Map();
  for (const pack of PACKS) {
    for (const entry of await readdir(`public/${pack}`, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const dir = (entry.parentPath ?? entry.path).split('\\').join('/');
      const rel = `${dir.slice(dir.indexOf(`public/${pack}`) + 'public/'.length)}/${entry.name}`;
      files.set(rel, await readFile(`${dir}/${entry.name}`));
    }
  }
  return files;
}

/** A Response for a request into one of the packs, or null when the URL is not one. */
export function respondStatic(files, path) {
  const at = path.search(/\/(facts|casts|stills)\//);
  if (at === -1) return null;
  const body = files.get(path.slice(at + 1).split(/[?#]/)[0]);
  return body ? new Response(body, { status: 200 }) : new Response('missing', { status: 404 });
}
