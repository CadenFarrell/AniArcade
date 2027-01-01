#!/usr/bin/env node
// The generators' cache of what each source answered, one file a show. generateFacts.js and
// generateStills.js share it. Answers never expire by themselves, which keeps an ordinary run
// quick and offline; `--refresh` marks the shows that need asking again.
import fs from 'node:fs';
import path from 'node:path';

// Which show a file is about: `anilist-media-v4-21.json`, `anilist-staff-21-p2.json`.
const idOf = (file) => Number(/-(\d+)(?:-p\d+)?\.json$/.exec(file)?.[1]);

export function openCache(dir) {
  const stale = new Set();
  const written = new Set();
  /** What the file holds, however old: what a failed request falls back on. */
  const last = (file) => {
    try {
      const p = path.join(dir, file);
      return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
    } catch { return null; }
  };
  return {
    last,
    /** null for an answer that is missing, or that a refresh wants again and has not had yet. */
    read: (file) => (!written.has(file) && (stale.has(file) || stale.has(idOf(file))) ? null : last(file)),
    write(file, data) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, file), JSON.stringify(data));
      written.add(file);
    },
    /** Wants these again: AniList ids (every file about them) or file names. */
    markStale: (keys) => { for (const k of keys) stale.add(k); },
    /** When the file was written, in ms; 0 if it is not there. */
    writtenAt: (file) => { try { return fs.statSync(path.join(dir, file)).mtimeMs; } catch { return 0; } },
  };
}

// The shows the fact generator found stale, for the stills generator, which runs after it and
// keeps its own files about the same shows. Added to, and emptied only once the stills are made,
// so a refresh stopped halfway does not forget them.
const PENDING = 'refresh-pending.json';
export const pendingShows = (cache) => cache.last(PENDING) ?? [];
export const addPendingShows = (cache, ids) => cache.write(PENDING, [...new Set([...pendingShows(cache), ...ids])]);
export const clearPendingShows = (cache) => cache.write(PENDING, []);
