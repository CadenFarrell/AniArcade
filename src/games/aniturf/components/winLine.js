import { TEAM_NAMES } from '../rules';

/** How the game was won, in one line — for the final board and the results. */
export function winLine(game) {
  const [winner, loser] = [TEAM_NAMES[game.winner], TEAM_NAMES[game.loser]];
  if (game.winBy === 'forfeit') return `${loser} had nobody left to guess.`;
  if (game.winBy === 'gift') return `${loser} guessed ${winner}’s last character for them.`;
  return `${winner} found all ${game.targets[game.winner]} of their characters.`;
}
