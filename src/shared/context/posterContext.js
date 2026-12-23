import { createContext, useContext } from 'react';

// The main profile's covers (utils/posterWall.js's `posterPool`), for every
// PosterWall on the page. HubScreen provides it once. Empty outside the hub (a
// component mounted alone in a test) and for a player with no list, where the
// wall falls back to the arcade's own print.
export const PosterContext = createContext([]);

export const usePosterPool = () => useContext(PosterContext);
