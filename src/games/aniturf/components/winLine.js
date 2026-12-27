import { TEAM_NAMES } from '../rules';

/** How the game was won, in one line — for the final board and the results. */
export function winLine(game) {
  const [winner, loser] = [TEAM_NAMES[game.winner], TEAM_NAMES[game.loser]];
  if (game.winBy === 'forfeit') return `${loser} had nobody left to guess.`;
  if (game.winBy === 'gift') return `${loser} guessed the last character ${winner} needed.`;
  return `${winner} found the ${game.targets[game.winner]} characters they needed.`;
}
