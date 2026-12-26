import { MIN_CARD_POOL } from './utils/cards';

// The note under each setting, in the two tiers SettingHelp renders: `short` is
// always on screen, `more` only when the player asks for it.
//
// One module rather than two copies of the copy, for the reason anifake/help.js
// gives: WavelengthSetup and OnlineLobby offer overlapping options, and two
// screens holding the same paragraph by convention is a promise nobody keeps.
//
// `sharedOnly` is a function because its wording depends on which pool is
// selected, and `clueMode` carries a blurb per mode rather than one paragraph —
// the three modes are three different games, and a single note describing all of
// them is what a settings screen looks like when nobody wanted to choose.

export const CLUE_MODE_HELP = {
  text: {
    label: 'Typed clue',
    tag: 'No list needed',
    short: 'The psychic types a clue that points to the target.',
    more: `Nobody needs an anime list for this one.`,
  },
  cards: {
    label: 'Clue cards',
    tag: 'Needs a list',
    short: 'The psychic picks the show or character that fits the target best.',
    more: `Everyone else only sees the card they pick.`,
  },
  readroom: {
    label: 'Read the room',
    tag: 'Needs a list',
    short: 'Everyone sees one card. Guess where the psychic put it.',
    more: `There is no clue. The psychic’s own answer is the target.`,
  },
};

export const sharedOnlyHelp = ({ noun }) => ({
  short: `Only use ${noun} that every player has on their list.`,
  more: `Turn this on if people keep getting cards they don’t know.`,
});

export const SETTING_HELP = {

  cardPool: {
    short: 'What the cards show.',
    // Also decides what the psychic's search box is searching in "Clue cards",
    // and which spectrums SpectrumPicker offers: half of them only make sense
    // about one pool, and that is not inferable from a control labelled "Cards".
    more: `The psychic only gets spectrums that fit your choice.`,
  },

  timed: {
    short: 'When time runs out, the target is shown.',
    more: `If you haven’t set your dial, you score nothing. It doesn’t lower the psychic’s score.`,
  },
};

// Said when the pool is too small to deal from, and it branches on the CAUSE
// rather than printing one line: with a short shared list this is the ordinary
// outcome, not an edge case, and the two remedies are opposite actions.
export const poolTooSmall = ({ eligible, noun, sharedOnly, players }) => (
  `Only ${eligible} ${noun} to draw from. This mode needs ${MIN_CARD_POOL}.${
    sharedOnly && players > 1
      ? ' Turn off “Shared cards only”, or add more lists.'
      : ' Add a bigger list, or switch to Typed clue.'
  }`
);
