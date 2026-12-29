import { AUTO_ROUNDS, MAX_PLAYERS, MIN_PLAYERS, ROLES_PER_ROUND, boardSize, isBuild, picksPerRound, roundsFor } from './rules';

export const TAGLINE = 'Draft a team from everyone’s lists, then vote on the best';

/**
 * How many characters a game needs from the lists: every pick of every round
 * (a drafted character is never dealt again), plus one board's worth of spare
 * so the first board still leaves a choice. deal.js reuses undrafted cards to
 * fill later boards, which is why this is not boards × rounds.
 */
export const cardsNeeded = (players, rounds, dealFrom = 'board') => picksPerRound(players) * rounds + (boardSize(players, dealFrom) - picksPerRound(players));

export const roundsWord = (n) => `${n} round${n === 1 ? '' : 's'}`;

/** What "Auto" plays, row by row: "3 rounds for up to 4 players, 2 for up to 6, 1 for up to 8". */
export const autoRoundsLine = () => AUTO_ROUNDS
  .map((r, i) => (i ? `${r.rounds} for up to ${r.upTo}` : `${roundsWord(r.rounds)} for up to ${r.upTo} players`))
  .join(', ');

/** "Only mine" needs a round's worth of written roles: a round deals five different ones. */
export const MIN_OWN_ROLES = ROLES_PER_ROUND;

/** Whether the chosen deck is short of written roles. A build has no roles to write. */
export const needsOwnRoles = (settings, ownRoles) => settings.mode !== 'build' && settings.roleDeck === 'mine' && ownRoles < MIN_OWN_ROLES;

/** The draft's word for what each player is making. */
export const sideWord = (game) => (isBuild(game) ? 'Build' : 'Team');

/** What "Next round" brings, under the finished reveal. */
export function nextNote(game) {
  if (!isBuild(game)) return `Next: ${game.dealFrom === 'random' ? 'new characters' : 'a new board'} and new roles.`;
  return game.themePick === 'shuffle' ? 'Next: a new theme.' : 'Next: new characters.';
}

/**
 * The reveal's words, on one device and online: a team's roles are turned over
 * one at a time, a build's votes all at once.
 */
export function revealWords(game, done, { host = 'Turn' } = {}) {
  const round = `Round ${game.round + 1}/${game.rounds}`;
  if (isBuild(game)) {
    return {
      tag: round,
      hint: done ? 'The build with the most votes scores a point.' : 'Every vote is in.',
      status: 'See how the votes fell.',
      button: 'Show the votes',
    };
  }
  return {
    tag: done ? round : `Role ${game.shown + 1}/${ROLES_PER_ROUND}`,
    hint: done ? 'Every role turned over.' : host,
    status: 'Next: another role.',
    button: 'Next role',
  };
}

/**
 * The StartBar line for setup and the lobby, and whether Start is open — one
 * function, so the two screens cannot disagree about why a game will not
 * start. `poolSize` is how many characters the lists could deal, `ownRoles`
 * how many roles this device has written.
 */
export function setupStatus({ count, settings, poolSize, ownRoles = 0, online = false }) {
  if (count < MIN_PLAYERS) {
    return {
      ready: false,
      status: online ? `Waiting for players. AniDraft needs ${MIN_PLAYERS}.` : `AniDraft needs ${MIN_PLAYERS} players.`,
    };
  }
  if (count > MAX_PLAYERS) return { ready: false, status: `AniDraft seats up to ${MAX_PLAYERS} players.` };
  const rounds = roundsFor(settings.rounds, count);
  const need = cardsNeeded(count, rounds, settings.dealFrom);
  if (poolSize < need) return { ready: false, status: `These lists have ${poolSize} characters, and the game needs ${need}.` };
  if (needsOwnRoles(settings, ownRoles)) {
    return { ready: false, status: `Write at least ${MIN_OWN_ROLES} roles, or use the built-in deck.` };
  }
  return { ready: true, status: `${count} ${settings.mode === 'build' ? 'players' : 'teams'} · ${roundsWord(rounds)} · ${settings.dealFrom === 'random' ? 'random characters' : `${boardSize(count)} cards a board`}` };
}
