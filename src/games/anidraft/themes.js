// The themes a "Best build" round is about: a question the table votes on, and
// the five things a build needs, each taken from a different character ("Gojo's
// Strength, Killua's Speed").
//
// roles.js's rule holds here too: a part is something to argue about, never a
// fact a profile would have to know. Every part reads after "their" ("Use their
// Evil Laugh"), which is how the draft's buttons say it.
//
// A room stores the ids. A part's id is its theme and its name, so renaming one
// makes a new id, and a room mid-round draws the old one as a Wildcard.
const theme = (id, name, question, parts) => ({
  id,
  name,
  question,
  parts: parts.map((p) => ({ id: `${id}-${p.toLowerCase().replace(/[^a-z]+/g, '-')}`, name: p, hint: '' })),
});

export const THEMES = [
  theme('fight', 'Strongest fighter', 'Who wins the fight?', ['Strength', 'Speed', 'Brains', 'Willpower', 'Special Move']),
  theme('roommate', 'Best roommate', 'Who’s the best roommate?', ['Cooking', 'Patience', 'Tidiness', 'Sense of Humour', 'Rent Money']),
  theme('heist', 'Perfect thief', 'Who pulls off the heist?', ['Master Plan', 'Stealth', 'Nerve', 'Disguise', 'Getaway Driving']),
  theme('island', 'Castaway', 'Who survives a desert island?', ['Survival Skills', 'Calm', 'Stamina', 'Luck', 'Fishing']),
  theme('band', 'Lead singer', 'Who fronts the best band?', ['Voice', 'Looks', 'Stage Presence', 'Songwriting', 'Hair']),
  theme('boss', 'Final boss', 'Who’s the best final boss?', ['Power', 'Evil Laugh', 'Sad Backstory', 'Outfit', 'Last Words']),
  theme('teacher', 'Best teacher', 'Who’s the best teacher?', ['Wisdom', 'Kindness', 'Storytelling', 'Classroom Control', 'Snack Drawer']),
  theme('leader', 'Best leader', 'Who would you follow anywhere?', ['Charisma', 'Courage', 'Tactics', 'Loyalty', 'Big Speech']),
  theme('chef', 'Top chef', 'Who wins the cooking contest?', ['Knife Skills', 'Taste', 'Creativity', 'Coolness Under Pressure', 'Apron']),
  theme('detective', 'Great detective', 'Who solves the mystery?', ['Eye for Detail', 'Logic', 'Gut Feeling', 'Memory', 'Dramatic Reveal']),
];

const BY_ID = new Map(THEMES.map((t) => [t.id, t]));
export const isTheme = (id) => BY_ID.has(id);

/** Every part of every theme, for roles.js's roleOf. */
export const PARTS = THEMES.flatMap((t) => t.parts);

/** A theme id back to its theme, or a stand-in for one from a newer deck. */
export const themeOf = (id) => BY_ID.get(id) ?? { id, name: 'Best build', question: 'Whose build is the best?', parts: [] };

/**
 * The next theme and its parts, as rules.js wants them. `pick` is a theme id,
 * or 'shuffle' for a random one the game has not had yet (`avoid`); once it has
 * had them all, any but the last.
 */
export function dealTheme(pick, avoid = [], rng = Math.random) {
  let id = pick;
  if (!isTheme(pick)) {
    const fresh = THEMES.filter((t) => !avoid.includes(t.id));
    const from = fresh.length ? fresh : THEMES.filter((t) => t.id !== avoid.at(-1));
    id = from[Math.floor(rng() * from.length)].id;
  }
  return { theme: id, roles: themeOf(id).parts.map((p) => p.id) };
}
