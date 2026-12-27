import { MAX_LIST_NAME_LEN } from './tiers';

// Names offered when a tier list is made, best first. Only ideas: anything may
// be typed. By the question the list answers, so nobody is offered "Best shows"
// for a list of traitors.
const BY_AXIS = {
  best: (year) => ['All-time', 'Best shows', `Best of ${year}`, 'Comfort shows', 'Hidden gems'],
  overrated: () => ['Underrated to overrated', 'Hot takes', 'Overhyped', 'Hidden gems'],
  rewatch: () => ['Rewatch list', 'Comfort shows', 'Never again'],
  favchar: (year) => ['All-time characters', 'Favourite characters', `Favourites of ${year}`],
  fight: () => ['Strongest characters', 'Who wins a fight', 'Power ranking'],
  betray: () => ['Least trustworthy', 'Biggest traitors', 'Loyal to the end'],
  roommate: () => ['Best roommates', 'Who I’d live with', 'Worst roommates'],
};
// "This or that" is always about favourites (duel.js), whatever setup shows.
const DUEL = {
  shows: (year) => ['Favourite shows', 'All-time', `Favourites of ${year}`],
  characters: (year) => ['Favourite characters', 'All-time characters', `Favourites of ${year}`],
};

const SHOWN = 4;
const fold = (s) => s.trim().toLowerCase();

/**
 * The ideas to show for what has been typed so far. `axis` is resolved
 * (axes.js getAxis) and `taken` is the names this player's lists already have.
 * Nothing once the text IS one of them, so a finished name has no list under it.
 */
export function nameIdeas({ axis, format = 'tiers', taken = [], year, typed = '' }) {
  const pool = axis.items === 'characters' ? 'characters' : 'shows';
  const ideas = format === 'duel'
    ? DUEL[pool](year)
    : axis.custom
      ? [axis.label.slice(0, MAX_LIST_NAME_LEN).trim()]
      : (BY_AXIS[axis.id] ?? DUEL[pool])(year);
  const used = new Set(taken.map(fold));
  const q = fold(typed);
  if (ideas.some((name) => fold(name) === q)) return [];
  return ideas
    .filter((name) => !used.has(fold(name)) && fold(name).includes(q))
    // What starts with the text comes first, since Tab takes the first.
    .sort((a, b) => fold(b).startsWith(q) - fold(a).startsWith(q))
    .slice(0, SHOWN);
}
