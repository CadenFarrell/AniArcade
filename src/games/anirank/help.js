// The note under each setting, in the two tiers SettingHelp renders: `short` is
// always on screen, `more` only when the player asks for it.
//
// Shared by AniRankSetup and OnlineLobby for the reason anifake/help.js gives —
// they held the same paragraphs by convention and it does not hold.
//
// `sharedOnly` is a function because its wording depends on two things the
// screen knows and this module cannot: which pool is selected (`shows` or
// `characters`, from the axis) and whether the format is a tier list. Those are
// not cosmetic variants — a tier list has no board and no answer key, so the
// reason to share a pool is completely different.

export const sharedOnlyHelp = ({ noun, tiering }) => ({
  short: `Only use ${noun} that every player has on their list.`,
  more: tiering
    ? `Lists are easier to compare when you have all seen the same things.`
    : `Everyone ranks the same ten, so it helps if you all know them.`,
});

export const SETTING_HELP = {
  blind: {
    short: 'Cards arrive one at a time and can’t be moved once placed.',
    more: 'Turn it off to see all ten and move them around first.',
  },

  scoring: {
    short: 'Score each board against the right order.',
    more: `Turn it off to just compare boards at the end.`,
  },
};
