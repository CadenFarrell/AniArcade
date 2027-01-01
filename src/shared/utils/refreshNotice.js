// What the hub says a background list refresh found (listRefresh.js). Apart from it because the
// menu needs only this at the start, and that file brings the whole list-merging code with it.

// Adds one run's findings to what the notice already shows, one line per
// profile, so two refreshes before the player looks read as one.
export function addRefreshFindings(findings, more) {
  const byId = new Map(findings.map((f) => [f.id, { ...f }]));
  for (const f of more) {
    const prev = byId.get(f.id);
    byId.set(f.id, prev
      ? { ...prev, name: f.name, shows: prev.shows + f.shows, characters: prev.characters + f.characters }
      : { ...f });
  }
  return [...byId.values()].filter((f) => f.shows > 0 || f.characters > 0);
}

function plural(n, word) {
  return `${n} new ${word}${n === 1 ? '' : 's'}`;
}

/**
 * The hub's one sentence for what the background refresh added:
 * "Added 2 new shows to your list and 1 new show to Sam's list." A profile
 * that only gained characters (a new season of a show it had) says so in
 * characters, because "0 new shows" reads as nothing happened. Empty string
 * when nothing was added.
 */
export function refreshNotice(findings, activeId) {
  const parts = findings
    .filter((f) => f.shows > 0 || f.characters > 0)
    .map((f) => {
      const what = f.shows > 0 ? plural(f.shows, 'show') : plural(f.characters, 'character');
      const whose = f.id === activeId ? 'your list' : `${f.name}'s list`;
      return `${what} to ${whose}`;
    });
  if (parts.length === 0) return '';
  const joined = parts.length === 1
    ? parts[0]
    : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `Added ${joined}.`;
}
