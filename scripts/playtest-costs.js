// Rewrites playtest/core/costs.json: how long each game's playtest runs last, which
// core/shard.js balances machines and processes by. Reads this laptop's last
// playtest-report/, so run it after a local sweep when a game has got much longer or
// shorter; a game the report lacks keeps its saved number. A new game needs nothing
// (it counts as typical until then).
//
//   node scripts/playtest-costs.js
import { writeFileSync } from 'node:fs';
import { gameFolders } from '../playtest/core/changed.js';
import { lastCosts } from '../playtest/core/shard.js';

const ids = Object.values(gameFolders()).sort();
const costs = {};
for (const layer of ['local', 'online']) {
  const ms = lastCosts(layer, ids);
  costs[layer] = Object.fromEntries(ids.filter((id) => ms[id]).map((id) => [id, Math.round(ms[id])]));
}
writeFileSync(new URL('../playtest/core/costs.json', import.meta.url), `${JSON.stringify(costs, null, 2)}\n`);
console.log(costs);
