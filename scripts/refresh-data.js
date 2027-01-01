#!/usr/bin/env node
// Brings every generated data file up to date, then says what changed.
//
//   npm run refresh              # everything, in the background: it can take an hour
//   npm run refresh -- --report  # only the comparison with what is committed
//
// .github/workflows/refresh-data.yml runs it on the 1st of every month and opens a pull request.
//
// Asks again for scores, popularity and favourites, and for everything about shows that were
// unfinished last time (generateFacts.js --refresh). A failed request keeps the answer already
// held. It never commits or deploys: read what it prints, then /ship, which runs the tests.
//
// It STOPS when shows, characters or any one field falls by more than 5% (factRefresh.js),
// because a source having a bad day looks exactly like a run that worked. The files are left as
// written for reading; nothing after the step that fell has run.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_FALL, coverageFalls, coverageOf } from '../src/shared/utils/factRefresh.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPORT_ONLY = process.argv.includes('--report');

// Before is what is COMMITTED, not what is on disk, so a run stopped halfway and started again
// still compares with what players have.
const committed = (file) => execFileSync('git', ['show', `HEAD:${file}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const onDisk = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const packFrom = (read) => JSON.parse(read(`public/facts/${JSON.parse(read('public/facts/index.json')).current}`));
// Both of these manifests carry their own show count.
const showsIn = (dir) => (read) => ({ shows: Number(JSON.parse(read(`public/${dir}/index.json`)).shows) });
const sizeOf = (file) => (read) => ({ size: read(file).length });

function whatMoved(before, after) {
  const names = (pack, other) => Object.keys(pack.shows).filter((k) => !other.shows[k]).map((k) => pack.shows[k].title ?? k);
  const list = (all) => (all.length ? `${all.length}: ${all.slice(0, 15).join(', ')}${all.length > 15 ? ', …' : ''}` : 'none');
  console.log(`   shows added ${list(names(after, before))}\n   shows gone ${list(names(before, after))}`);
  const moves = Object.keys(after.shows)
    .map((k) => ({ title: after.shows[k].title ?? k, from: before.shows[k]?.averageScore, to: after.shows[k].averageScore }))
    .filter((m) => m.from != null && m.to != null && m.from !== m.to)
    .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from));
  console.log(`   scores moved on ${moves.length} shows${moves.length ? `, most: ${moves.slice(0, 8).map((m) => `${m.title} ${m.from} → ${m.to}`).join(', ')}` : ''}`);
}

// Casts at 1500, the size that is live: the generator's own default is a smaller pack.
const STEPS = [
  { name: 'Fact pack', args: ['generateFacts.js', '--refresh'], count: (read) => coverageOf(packFrom(read)), more: () => whatMoved(packFrom(committed), packFrom(onDisk)) },
  { name: 'Casts', args: ['generateCasts.js', '--limit', '1500'], count: showsIn('casts') },
  { name: 'Episode stills', args: ['generateStills.js', '--refresh'], count: showsIn('stills') },
  { name: 'Popular art', args: ['generatePopular.js'], count: sizeOf('src/hub/popularArt.js') },
  { name: 'Name order', args: ['generateNames.js', '--refresh'], count: (read) => ({ ...sizeOf('src/shared/utils/familyFirst.js')(read), short: read('src/shared/utils/shortNames.js').length }) },
];

const summary = [];
for (const step of STEPS) {
  if (!REPORT_ONLY) {
    console.log(`\n━━ ${step.name}`);
    const { status } = spawnSync(process.execPath, step.args, { cwd: ROOT, stdio: 'inherit' });
    if (status !== 0) {
      console.error(`\n✗ ${step.name} failed (exit ${status}). Nothing after it ran.`);
      process.exit(1);
    }
  }
  const before = step.count(committed);
  const after = step.count(onDisk);
  const falls = coverageFalls(before, after);
  if (falls.length) {
    console.error(`\n✗ ${step.name} lost more than ${MAX_FALL * 100}%. Nothing after it ran; do not ship this.`);
    for (const f of falls) console.error(`   ${f.what}: ${f.before} → ${f.after}`);
    process.exit(1);
  }
  summary.push({ step, before, after });
}

console.log('\n━━ What changed');
for (const { step, before, after } of summary) {
  const moved = Object.keys({ ...before, ...after }).filter((k) => (before[k] ?? 0) !== (after[k] ?? 0));
  console.log(`${step.name}: ${moved.map((k) => `${k} ${before[k] ?? 0} → ${after[k] ?? 0}`).join(' · ') || 'same counts'}`);
  step.more?.();
}
console.log('\nNothing is committed or live yet: read the above and facts/looks-dropped.json, then /ship.');
