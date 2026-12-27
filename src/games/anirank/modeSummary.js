import { getAxis, isCustom, isOpinion } from './axes';
import { BOARD_SIZE } from './rules';

// The setup card in one sentence or three: what the table is about to play,
// said back to it under its answers (ModeCard). A guest's lobby shows modeLines
// INSTEAD of the questions, in words the host shares, because a prompt the
// host wrote exists on their phone alone (OnlineLobby).

// "Release date" → "release date", but a site's name keeps its capital.
const midSentence = (label) => (label.startsWith('AniList') ? label : label.charAt(0).toLowerCase() + label.slice(1));

/**
 * A round's mode as [name, value] pairs, one line each in a guest's lobby: the
 * sentence packed four facts between commas and was hard to pick apart. Rounds
 * and scoring are left out, since the settings under it already say them. A
 * comparison is one plain sentence, so it has no lines.
 */
export function modeLines({ axis: spec, format = 'round', popular = false, rounds = 0 }) {
  if (format !== 'round') return [];
  const axis = getAxis(spec);
  const noun = axis.items === 'characters' ? 'characters' : 'shows';
  const top = axis.topLabel.charAt(0) + axis.topLabel.slice(1).toLowerCase();
  return [
    ['Rank', `${BOARD_SIZE} ${popular ? 'well-known ' : ''}${noun}`],
    ['In order of', axis.label],
    isOpinion(axis)
      ? ['Whose order', rounds === 1 ? 'One player’s' : 'A different player’s each round']
      : ['Top of the list', top],
  ];
}

export function modeSummary({ axis: spec, format = 'round', online = false, popular = false, rounds = 0, scoring = true }) {
  const axis = getAxis(spec);
  const noun = axis.items === 'characters' ? 'characters' : 'shows';

  if (format !== 'round') {
    if (format === 'duel' && !online) {
      return `Sort your ${noun} into piles, then pick between two at a time. You get your order with scores, and it is saved.`;
    }
    if (online) return 'Everyone sends a tier list they already built, and you see where you agree.';
    const how = isCustom(axis) ? `by ${axis.text}` : axis.label;
    return format === 'ranked'
      ? `Put all your ${noun} in one order, ${how}. It is saved, with no points.`
      : `Sort all your ${noun} into rows, ${how}. The list is saved, with no points.`;
  }

  const length = rounds > 0 ? `${rounds} ${rounds === 1 ? 'round' : 'rounds'}.` : 'Rounds until you stop.';
  const points = scoring ? '' : ' No points.';
  if (isOpinion(axis)) {
    const how = isCustom(axis) ? ` by ${axis.text},` : `, ${axis.label},`;
    const turns = rounds === 1 ? '' : ' A different player each round.';
    return `${length} Rank ${BOARD_SIZE} ${noun}${how} the way one player would.${turns}${points}`;
  }
  return `${length} Rank ${BOARD_SIZE} ${popular ? 'well-known ' : ''}${noun} by ${midSentence(axis.label)}, `
    + `${axis.topLabel.toLowerCase()} first.${points}`;
}
