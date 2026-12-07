import { DEFAULT_PREFS } from './prefs';
import { MAX_BID, MIN_PLAYERS } from './rules';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches the sheet.
export const HOW_TO = {
  goal: 'Bid how many of a category you can name. The top bidder has to name that many before the clock runs out.',
  players: `${MIN_PLAYERS}+ players (2+ online)`,
  sections: [
    {
      title: 'A round',
      items: [
        'A category comes up, like “characters from Naruto”, “characters with pink hair” or “anime animated by MAPPA”.',
        `The opener bids first. Going round the table, everyone raises (up to ${MAX_BID}) or drops out for the round.`,
        `When nobody will raise, the top bidder has ${DEFAULT_PREFS.seconds} seconds (by default) to type that many answers.`,
        'Repeats count once. “Kakashi” is fine for Kakashi Hatake.',
      ],
    },
    {
      title: 'Checking',
      items: [
        'Answers are checked against everyone’s lists and the arcade’s facts on popular shows.',
        'A name the arcade doesn’t know goes to the rest of the table to accept or reject after the clock.',
        'Hair and eye colours come from fan-art tags. A close shade (red hair for “pink hair”) goes to the table rather than being marked wrong.',
        'Online the table votes: half saying yes accepts a name, more than half saying no rejects it.',
        'A name it knows doesn’t fit is marked wrong straight away. If the arcade got it wrong, the namer can Challenge it while the clock runs, and it goes to the table.',
        'On one device the clock starts when the namer has the device and presses Start my clock.',
      ],
    },
    {
      title: 'Scoring',
      items: [
        'Name them all: you score your bid.',
        'Fall short: everyone else scores half your bid, rounded up.',
        'One category a round. The opener moves one seat each round, and by default the game goes round the table '
          + `${DEFAULT_PREFS.laps === 1 ? 'once' : `${DEFAULT_PREFS.laps} times`}, so everyone opens equally often. Highest total wins.`,
      ],
    },
    {
      title: 'Settings worth knowing',
      items: [
        'Choose shows: untick a show and no category is drawn from it. Every show starts ticked, and the game remembers your picks.',
      ],
    },
  ],
};
