import { DEFAULT_PREFS, PROMPT_OPTIONS } from './prefs';
import { MIN_PLAYERS, REASONS } from './rules';
import { MAX_DEPTH, PICKS } from './prompts';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches the sheet.
const promptLabel = (id) => PROMPT_OPTIONS.find((o) => o.id === id)?.label ?? id;

export const HOW_TO = {
  goal: 'Name something that fits the prompt — but not what the judge names. Last dodger standing wins.',
  players: `${MIN_PLAYERS}+ players: one judge, everyone else dodges`,
  sections: [
    {
      title: 'A round',
      items: [
        'One player is the judge for the whole game. Everyone else is a dodger.',
        'A prompt comes up, like “Action anime from the 2010s” or “Female characters with blue hair”.',
        `The judge and every dodger type one answer in secret, ${DEFAULT_PREFS.seconds} seconds each (by default). Then they are all shown together.`,
        'On one device, pass it round: each player’s clock starts when they press Start my clock.',
      ],
    },
    {
      title: 'Losing a life',
      items: [
        `A dodger starts with ${DEFAULT_PREFS.lives} lives (by default) and loses one when their answer:`,
        `is the judge’s answer — ${REASONS.caught.toLowerCase()}. “Kakashi” counts as Kakashi Hatake;`,
        'doesn’t fit the prompt;',
        'is blank when the clock runs out;',
        'or repeats one of their own earlier answers.',
        'One life a round at most. A round that would knock out every dodger still in doesn’t count.',
        'Last dodger with a life wins. The judge referees and doesn’t win or lose.',
      ],
    },
    {
      title: 'The judge',
      items: [
        'The judge’s answer has to fit too: one the arcade knows is wrong, or one they gave before, can’t be locked in.',
        'If the table rejects the judge’s answer, nobody is caught that round.',
        'The judge wants to say what the dodgers will say. The dodgers want to say anything else.',
      ],
    },
    {
      title: 'Checking',
      items: [
        'Answers are checked against everyone’s lists and the arcade’s facts on popular shows.',
        'One the arcade doesn’t know goes to the table to accept or reject. Online the table votes: half saying yes accepts, more than half saying no rejects.',
        'One it knows doesn’t fit is marked wrong, with the reason. If the arcade got it wrong, its owner can Challenge it and the table decides.',
      ],
    },
    {
      title: 'The prompts',
      items: [
        `${promptLabel('ladder')} (the default): each prompt narrows the last — “Any anime”, then “Action anime”, then “Action anime from the 2010s”. After ${MAX_DEPTH} narrowings, or when it can’t narrow further, a new theme starts.`,
        `${promptLabel('pick')}: the judge picks the next prompt from ${PICKS} narrower ones.`,
        `${promptLabel('write')}: the judge types the prompt, and the table rules on every answer.`,
        'Fewer answers fit a narrower prompt, so it gets harder to dodge.',
      ],
    },
    {
      title: 'Settings worth knowing',
      items: [
        'Choose shows: untick a show and no prompt is built from it. Every show starts ticked, and the game remembers your picks.',
      ],
    },
  ],
};
