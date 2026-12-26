import { RACE, SIMULTANEOUS, LIVES } from './rules';

// The mode picker's table and the rules sheet's list: AniTune's three modes,
// in AniFrame's words. Nothing looks a mode up by id; a screen that ever names
// the current mode needs a resolver that falls back to RACE (an id can arrive
// from a saved prefs blob or an older build's room).
export const MODES = [
  {
    id: RACE,
    icon: 'bell', // a name from shared/ui/icons.js
    label: 'Race',
    blurb: 'The first right answer scores. Get it wrong and you’re out for that frame.',
  },
  {
    id: SIMULTANEOUS,
    icon: 'pencil',
    label: 'Everyone guesses',
    blurb: 'Everyone answers, and everyone who is right scores.',
  },
  {
    id: LIVES,
    icon: 'heart',
    label: 'Last one standing',
    blurb: 'Everyone answers. A wrong or missing answer costs a life. Last player in wins.',
  },
];
