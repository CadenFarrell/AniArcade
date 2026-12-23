// Loads the stills pack: episode frames, generated offline by generateStills.js
// and served from public/stills/ (shape: shared/utils/stillsFormat.js). The
// same two-step layout as the fact and cast packs — a small manifest fetched
// no-store, naming an immutable version folder that can be cached hard:
//
//   stills/index.json            { current: 'vN', generatedAt, shows }
//   stills/vN/index.json         every show with frames: titles, stats, its file
//   stills/vN/<anilistId>.json   one show's frames
//
// AniFrame reads its frames; AniFrame, AniTune, AniRank, AniGuess and AniFake
// read its index, the list behind every "Any popular show" pool (shared/showGuess/
// popularPool.js). Only once a game is being set up or dealt, so a player who
// never opens one never downloads a byte of it. The images
// themselves are not here: a frame is a link to the streaming site's CDN,
// loaded by the player's browser as a plain <img> (FrameView).
//
// Every failure resolves to "nothing", never a throw, and is forgotten so the
// next call retries: a deal that finds no frames says so in words (deal.js's
// caller), and a dropped connection should not stay dropped for the session.
import { decodeIndex, decodeShowFile } from '../utils/stillsFormat';

const base = () => import.meta.env?.BASE_URL || '/';

let indexPending = null;
const filePending = new Map();
// The version folder the loaded index came from, for its show files.
let current = null;

async function fetchJson(path, init) {
  const res = await fetch(`${base()}${path}`, init);
  if (!res.ok) throw new Error(`stills pack: HTTP ${res.status} for ${path}`);
  return res.json();
}

/** Every show with frames → `{ shows: Map, aliases: Map }`, or null when the pack cannot be reached. */
export function loadStillsIndex() {
  if (!indexPending) {
    indexPending = (async () => {
      const manifest = await fetchJson('stills/index.json', { cache: 'no-store' });
      if (typeof manifest?.current !== 'string' || !/^v\d+$/.test(manifest.current)) throw new Error('stills pack: no current version');
      const index = decodeIndex(await fetchJson(`stills/${manifest.current}/index.json`));
      current = manifest.current;
      return index;
    })().catch((err) => {
      console.warn(err);
      indexPending = null;
      return null;
    });
  }
  return indexPending;
}

/** One show's frames → `{ first, later }`, or null when its file cannot be read. */
export function loadShowStills(file) {
  if (!current || !file) return Promise.resolve(null);
  const path = `stills/${current}/${file}.json`;
  if (!filePending.has(path)) {
    filePending.set(path, fetchJson(path).then(decodeShowFile).catch((err) => {
      console.warn(err);
      filePending.delete(path);
      return null;
    }));
  }
  return filePending.get(path);
}
