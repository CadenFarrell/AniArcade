import { createContext, useContext } from 'react';

// What every PosterWall on the page hangs, provided once by HubScreen:
//   pool  the main profile's covers (utils/posterWall.js's `posterPool`)
//   draw  a number that changes with each draw of the menu's faces, so the walls
//         are fresh every visit and still hold still for a whole game
// Empty outside the hub (a component mounted alone in a test) and for a player
// with no list, where the wall falls back to the arcade's own print.
export const PosterContext = createContext({ pool: [], draw: 0 });

export const usePosters = () => useContext(PosterContext);
