import { getAxis, isCustom, isOpinion } from './axes';
import { BOARD_SIZE } from './rules';

// The setup card in one sentence or three: what the table is about to play,
// said back to it under its answers (ModeCard).

// "Release date" → "release date", but a site's name keeps its capital.
const midSentence = (label) => (label.startsWith('AniList') ? label : label.charAt(0).toLowerCase() + label.slice(1));

const sentence = (caps) => caps.charAt(0) + caps.slice(1).toLowerCase();

/**
 * What to do on a tier list's board and which end is which, under its name. It
 * read "Best → Worst · Shows · #1 = BEST", which nobody could follow (Caden,
 * 2026-12-26). A built-in opinion's ends come from its label, because its
 * topLabel alone can be a fragment ("FOREVER" for "Rewatch forever").
 */
export function boardLine({ axis, items, ranked = false }) {
  const noun = items === 'characters' ? 'characters' : 'shows';
  const halves = isCustom(axis) ? [] : axis.label.split(' → ');
  const [top, bottom] = halves.length === 2 ? halves : [sentence(axis.topLabel), sentence(axis.bottomLabel)];
  const by = isCustom(axis) ? ` by ${axis.text}` : halves.length === 2 ? '' : ` by ${midSentence(axis.label)}`;
  return ranked
    ? `Put your ${noun} in order${by}. Number 1: ${top}. Last place: ${bottom}.`
    : `Sort your ${noun} into rows${by}. Top row: ${top}. Bottom row: ${bottom}.`;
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
    return `Sort all your ${noun} into rows or one order, ${how}. The list is saved, with no points.`;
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
