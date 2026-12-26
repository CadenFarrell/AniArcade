import { getAxis, isCustom, isOpinion } from './axes';
import { BOARD_SIZE } from './rules';

// The setup card in one sentence or three: what the table is about to play,
// said back to it under its answers (ModeCard). A guest's lobby shows this
// INSTEAD of the questions, as a string the host shares, because a prompt the
// host wrote exists on their phone alone (OnlineLobby).

// "Release date" → "release date", but a site's name keeps its capital.
const midSentence = (label) => (label.startsWith('AniList') ? label : label.charAt(0).toLowerCase() + label.slice(1));

export function modeSummary({ axis: spec, format = 'round', online = false, popular = false, rounds = 0, scoring = true }) {
  const axis = getAxis(spec);
  const noun = axis.items === 'characters' ? 'characters' : 'shows';

  if (format !== 'round') {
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
