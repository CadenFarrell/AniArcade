#!/usr/bin/env node
// Character looks (hair colour, eye colour, glasses) from DeepGHS's Anime
// Character Index on Hugging Face (huggingface.co/datasets/deepghs/character_index,
// MIT), built from Danbooru's tags. pack-v7's `looks` field, read by AniQuiz's
// Looks topic and AniOut's hair check.
//
// The whole index is ONE file (characters.json, ~4.7 MB, ~7,400 characters), so
// this is one download, cached whole. It is pinned to a dataset revision rather
// than `main`: the index is regenerated upstream from time to time, and a pack
// rebuilt from a warm cache should not quietly change which characters it covers.
// Bump REVISION (and the cache name with it) to take a newer index.
//
// What a record MEANS, and the name + series + gender match that stands in for
// the AniList id this dataset lacks, is outsideFacts.js (looksFor), with tests.
// This file is the download, the cache and the coverage line.
import { deepghsIndex, looksFor } from '../src/shared/utils/outsideFacts.js';

const REVISION = '5ee6075ff09f82c27e23f33044b9f9cabaf1e8c3';
const URL = `https://huggingface.co/datasets/deepghs/character_index/resolve/${REVISION}/characters.json`;
const USER_AGENT = 'AniArcade-facts/1.0 (+https://aniarcade.web.app)';
const CACHE = `deepghs-characters-${REVISION.slice(0, 8)}.json`;

async function records({ cache, log }) {
  const hit = cache.read(CACHE);
  if (Array.isArray(hit)) return hit;
  log('  downloading DeepGHS character index…');
  const res = await fetch(URL, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
  if (!res.ok) {
    // Looks are an extra, never a reason to fail a pack: the run carries on
    // without them, and the coverage line below says 0 out loud.
    log(`  ⚠️  DeepGHS answered ${res.status}; no looks this run`);
    return [];
  }
  const data = await res.json();
  if (!Array.isArray(data)) return [];
  cache.write(CACHE, data);
  return data;
}

/**
 * Rows of `looks` for the pack's characters. `cast` is collect()'s
 * `meta.cast` ({ key, name, shows }), `groups` its `meta.groups` (each with
 * `titles`), and `genders` the AniList gender per character key.
 */
export async function collectLooks(cast, groups, genders, { cache, log }) {
  const index = deepghsIndex(await records({ cache, log }));
  const titlesOf = new Map(groups.map((g) => [g.key, g.titles ?? []]));
  const rows = [];
  for (const c of cast) {
    const titles = c.shows.flatMap((k) => titlesOf.get(k) ?? []);
    const looks = looksFor(index, { name: c.name, gender: genders.get(c.key), titles });
    if (looks) rows.push({ kind: 'character', key: c.key, field: 'looks', value: looks });
  }
  log(`  looks: ${rows.length}/${cast.length} characters`);
  return rows;
}
