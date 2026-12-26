import { MAX_DEALS } from './rules';

// The note under each setting, in the two tiers SettingHelp renders: `short` is
// always on screen, `more` only when the player asks for it.
//
// A module rather than two copies of the copy, for the reason
// components/AniTuneSettings.jsx was extracted: AniFakeSetup and OnlineLobby
// offer nearly the same options and used to hold the same paragraphs
// word-for-word, which is a promise nobody keeps. They had already drifted —
// the lobby's "shared characters" note had lost "and unfalsifiable for the
// fake", so the two screens were quietly explaining the setting differently.
//
// `fame` carries no `short`: that line is getFame(id).blurb and changes with the
// level, so the screens pass it in. Everything else is fixed text.
export const SETTING_HELP = {
  // One line per pool, since the choice changes who needs a list.
  pool: {
    lists: 'The secret character comes from the table’s own lists.',
    popular: 'Main characters from popular shows. No list needed.',
  },

  laps: {
    short: 'How many clues each player gives before the vote.',
    more: `More clues make the fake easier to find.`,
  },

  clueSeconds: {
    short: 'How long each player has to give a clue.',
    more: `If time runs out, the clue list shows no clue for that player.`,
  },

  sharedOnly: {
    short: 'Only use characters that every player has on their list.',
    more: `Turn this on if people keep getting characters they don’t know.`,
  },

  fame: {
    more: `A character nobody remembers makes it hard to give clues or catch the fake.`,
  },

  // The re-deal rules used to be stated in full here and nowhere else. Most of
  // them now live on the card-check screens themselves (components/CardCheck.jsx
  // and SecretReveal.jsx), which is where a table is actually deciding — this is
  // the host choosing whether to offer the phase at all.
  //
  // "Anonymously" survives into the short line on purpose: it is the single fact
  // that makes the setting safe to turn on, and a host who does not know it may
  // reasonably leave it off.
  allowRedeal: {
    short: 'If someone doesn’t know their character, they can '
      + 'secretly ask for a new deal.',
    more: `Up to ${MAX_DEALS - 1} new deals a round. Everyone gets a new character, but the fake stays the same.`,
  },

  talkMode: {
    short: 'Say your clue out loud, then tap to pass the turn.',
    more: `Clues aren’t saved, so you have to remember them for the vote.`,
  },
};
