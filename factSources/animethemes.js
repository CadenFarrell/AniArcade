#!/usr/bin/env node
// Theme songs, from AnimeThemes' GraphQL API (graphql.animethemes.moe) — the
// same public API AniTune plays openings from. pack-v5's `themes` field.
//
// GraphQL, not the REST API this used to call: on 2026-11-29 every
// api.animethemes.moe route answered 503 while the GraphQL endpoint served the
// same records. Each record is mapped back to the REST shape (`slim`) that the
// cache files and themesFromAnimeThemes were written against, so a warm cache
// from the REST days is still read as-is.
//
// Looked up by AniList id, which AnimeThemes stores as an external "resource"
// beside MAL and Kitsu, so a theme lands on exactly the franchise collect()
// grouped — no title matching, which is the thing that went wrong every time
// this repo has tried it. Fifty ids to a request: the whole catalog is a few
// dozen requests, against a limit of 90 a minute.
//
// What a response MEANS (which themes, how many, in what order) is
// themesFromAnimeThemes in src/shared/utils/outsideFacts.js, where it has
// tests. This file is the network and the cache.
//
// Not animethemesClient.js, for one reason that file states itself: the API
// bot-filters on User-Agent, Node's fetch sends none, and the browser client
// cannot set one (it is a forbidden header there). A Node caller has to.
import { themesFromAnimeThemes } from '../src/shared/utils/outsideFacts.js';

const ENDPOINT = 'https://graphql.animethemes.moe/';
const USER_AGENT = 'AniArcade-facts/1.0 (+https://aniarcade.web.app)';
const BATCH = 50;
// 90 requests a minute, measured from x-ratelimit-limit; 700ms stays under it.
const MIN_INTERVAL_MS = 700;

// One file per AniList id, holding the AnimeThemes records attached to it
// (usually one, sometimes none). Per id rather than per batch so a re-run with a
// different catalog reuses everything it already has. v2 added each theme's
// `group`: without it a dub's themes ("English Version - 4Kids") read as the
// show's own, which put the 4Kids "One Piece Theme" among One Piece's openings.
const CACHE = (id) => `animethemes-v2-${id}.json`;

let lastAt = 0;
// CORS is not in play in Node, but the same lesson as anilistClient.js: a
// missing header is null, never 0, or a 503 with no Retry-After retries at once.
function headerNumber(res, name) {
  const raw = res.headers.get(name);
  if (raw == null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

async function postQuery(query, variables, log) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const wait = MIN_INTERVAL_MS - (Date.now() - lastAt);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastAt = Date.now();
    let res;
    try {
      res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables }),
      });
    } catch (err) {
      log(`    AnimeThemes request failed (${err.message}), retrying`);
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      const after = headerNumber(res, 'Retry-After');
      await new Promise((r) => setTimeout(r, after != null ? after * 1000 : 2000 * attempt));
      continue;
    }
    if (!res.ok) throw new Error(`AnimeThemes HTTP ${res.status}`);
    const json = await res.json();
    // A GraphQL error is a 200 carrying `errors`: fail the batch rather than
    // read a half answer as "these shows have no themes".
    if (json?.errors?.length || !json?.data) throw new Error(`AnimeThemes: ${json?.errors?.[0]?.message ?? 'no data'}`);
    return json.data;
  }
  throw new Error('AnimeThemes request failed after retries');
}

// Only what themesFromAnimeThemes reads, so the cache stays small — in the REST
// shape the cache has always held (`name`, a string song title, `artists`).
const slim = (anime) => ({
  name: anime?.title?.romaji ?? null,
  animethemes: (anime?.themes ?? []).map((t) => ({
    type: t?.type ?? null,
    sequence: t?.sequence ?? null,
    group: t?.group?.name ?? null,
    song: t?.song
      ? {
        title: t.song.title?.romaji ?? null,
        // Credits name writers too, and a group once per member singing: performers only, once each.
        artists: [...new Set((t.song.staff ?? []).filter((s) => s?.role === 'Performance').map((s) => s.artist?.name?.main).filter(Boolean))]
          .map((name) => ({ name })),
      }
      : null,
  })),
});

const BY_ANILIST = `query ByAniList($ids: [Int!]!) {
  filterAnimeByExternalSite(site: ANILIST, id: $ids) {
    title { romaji }
    resourcesV2 { site externalId }
    themes {
      type sequence group { name }
      song { title { romaji } staff { role artist { name { main } } } }
    }
  }
}`;

async function fetchBatch(ids, log) {
  const byId = new Map(ids.map((id) => [id, []]));
  // GraphQL does not page this list, so one request answers the whole batch.
  const data = await postQuery(BY_ANILIST, { ids }, log);
  for (const anime of data?.filterAnimeByExternalSite ?? []) {
    // A record can carry several AniList resources (a split cour); it belongs
    // to every requested id among them.
    for (const r of anime?.resourcesV2 ?? []) {
      if (r?.site !== 'ANILIST') continue;
      const id = Number(r.externalId);
      if (byId.has(id)) byId.get(id).push(slim(anime));
    }
  }
  return byId;
}

/**
 * `themes` rows for every franchise in `groups` (collect()'s meta.groups). A
 * failed batch costs those shows their themes and nothing else.
 */
export async function collectThemes(groups, { cache, log }) {
  const ids = [...new Set(groups.flatMap((g) => g.memberIds))];
  const records = new Map();
  const missing = [];
  for (const id of ids) {
    const hit = cache.read(CACHE(id));
    if (hit) records.set(id, hit);
    else missing.push(id);
  }
  log(`  AnimeThemes: ${ids.length - missing.length} cached, ${missing.length} to fetch`);
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH);
    try {
      for (const [id, found] of await fetchBatch(batch, log)) {
        cache.write(CACHE(id), found);
        records.set(id, found);
      }
      log(`    ${Math.min(i + BATCH, missing.length)}/${missing.length}`);
    } catch (err) {
      for (const id of batch) { const old = cache.last(CACHE(id)); if (old) records.set(id, old); }
      log(`    batch at ${i} SKIPPED: ${err.message}`);
    }
  }

  const rows = [];
  for (const group of groups) {
    const themes = themesFromAnimeThemes(group.memberIds.map((id) => records.get(id) ?? []));
    if (themes) rows.push({ kind: 'show', key: group.key, field: 'themes', value: themes });
  }
  return rows;
}
