// The options a tap on a seat's face offers (PlayerSlot's `menu`), built here
// so every roster says them in the same words: `text` is what the slot shows,
// `label` the accessible name the playtest bots and the component tests press
// ("Choose Mia's character", "Remove Mia") — the names the old corner chips
// had, kept when the chips moved behind the face (2026-12-01).

/** Choose the character this player wears. */
export const chooseFaceItem = (player, onClick) => ({
  text: 'Change character', label: `Choose ${player.name}'s character`, icon: 'mask', onClick,
});

/** Take this player out of the game. */
export const removeItem = (player, onClick) => ({
  text: 'Remove', label: `Remove ${player.name}`, icon: 'cross', tone: 'danger', onClick,
});

/**
 * Bring this player's list in, or bring it up to date: one item, worded by
 * which of the two there is to do. `mine` for your own seat in a lobby, the
 * only one a phone can change there.
 */
export const listItem = (player, onClick, { mine = false } = {}) => {
  const verb = player.animeList?.length ? 'Update' : 'Add';
  return {
    text: mine ? `${verb} my list` : `${verb} list`,
    label: mine ? `${verb} my list` : `${verb} ${player.name}'s list`,
    icon: 'link',
    onClick,
  };
};
