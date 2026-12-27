// One strategy per registered game, keyed by the descriptor's `id` (which is
// not always the folder name: wavelength/ is `aniwave`, categories/ is `anitag`).
// A game added to hub/registry.js with no entry here fails its playtest on
// purpose, rather than being silently skipped.
import aniguess from './aniguess.js';
import anitune from './anitune.js';
import anirank from './anirank.js';
import anifake from './anifake.js';
import aniwave from './aniwave.js';
import anitag from './anitag.js';
import aniquiz from './aniquiz.js';
import aniturf from './aniturf.js';
import anipeek from './anipeek.js';
import aniout from './aniout.js';
import aniname from './aniname.js';
import anichain from './anichain.js';
import anidraft from './anidraft.js';
import anisketch from './anisketch.js';
import aniframe from './aniframe.js';
import anidodge from './anidodge.js';
import aniact from './aniact.js';

export const strategies = { aniguess, anitune, anirank, anifake, aniwave, anitag, aniquiz, aniturf, anipeek, aniout, aniname, anichain, anidraft, anisketch, aniframe, anidodge, aniact };
