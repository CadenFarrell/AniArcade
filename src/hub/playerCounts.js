// How many people a game seats, as its hub tile says it. The numbers sit on each
// game's descriptor as literals: rules.js has the real limits, but importing it
// there would pull every game's rules into the hub's startup bundle.
// playerCounts.test.js holds the two equal. The minimum is the one-device one.

/** "3+" or "3–8". */
export const playersShort = ({ min, max }) => (max ? `${min}–${max}` : `${min}+`);

/** The same for a screen reader: "3 to 8 players". */
export const playersWords = ({ min, max }) => (max ? `${min} to ${max} players` : `${min} or more players`);
