import { MAX_LIST_NAME_LEN } from './tiers';

// The name offered when a tier list is made: the first that fits. Only an idea: anything may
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
  look: () => ['Best character designs', 'Best outfits', 'Best hair'],
};
// "This or that" is always about favourites (duel.js), whatever setup shows.
const DUEL = {
  shows: (year) => ['Favourite shows', 'All-time', `Favourites of ${year}`],
  characters: (year) => ['Favourite characters', 'All-time characters', `Favourites of ${year}`],
};

const fold = (s) => s.trim().toLowerCase();

/**
 * The one name that finishes what has been typed, or null. `axis` is resolved
 * (axes.js getAxis) and `taken` is the names this player's lists already have.
 * Null too once the text IS the name, so there is nothing left to take.
 */
export function nameIdea({ axis, format = 'tiers', taken = [], year, typed = '' }) {
  const pool = axis.items === 'characters' ? 'characters' : 'shows';
  const ideas = format === 'duel'
    ? DUEL[pool](year)
    : axis.custom
      ? [axis.label.slice(0, MAX_LIST_NAME_LEN).trim()]
      : (BY_AXIS[axis.id] ?? DUEL[pool])(year);
  const used = new Set(taken.map(fold));
  const start = typed.toLowerCase();
  return ideas.find((name) => (
    !used.has(fold(name)) && name.length > typed.length && name.toLowerCase().startsWith(start)
  )) ?? null;
}
