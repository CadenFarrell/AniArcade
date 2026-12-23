import { createContext, useContext } from 'react';

// What every PosterWall on the page hangs, provided once by HubScreen:
//   pool  the main profile's covers (utils/posterWall.js's `posterPool`), or
//         popular shows' for a player with no list (hub/usePopularArt.js)
//   draw  a number that changes with each draw of the menu's faces, so the walls
//         are fresh every visit and still hold still for a whole game
//   pending  the popular covers are on their way: show light, not the print,
//         or a first visit would flash one picture and swap it for another
// Empty outside the hub (a component mounted alone in a test), where the wall
// falls back to the arcade's own print.
export const PosterContext = createContext({ pool: [], draw: 0, pending: false });

export const usePosters = () => useContext(PosterContext);
