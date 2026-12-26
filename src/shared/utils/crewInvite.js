import { CREW_CODE_RE, cleanCrewName } from './crew';

// A room's invitation to a crew: `state/crewInvite`, read off the raw snapshot
// by useRoomCore like the night beside it, so no game's hook knows it exists.
//
//   { code, name, by, byName, joined: { [playerId]: code } }
//
// It only ever OFFERS. Each device joins by its own press (CrewInvite.jsx),
// because joining makes that device post every game it finishes from then on,
// which nobody else at the table may switch on for it.
//
// Anyone at the table may invite, and a second invite replaces the first. That
// is why `joined` holds the CODE and not `true`: a "I'm in" that lands just
// after the invite was replaced is about the old crew, and is not counted.
//
// The code is in `state/`, which every member reads: being in the room IS the
// invitation, as it is for anyone a member reads the code out to.

/** What an inviter writes. */
export const makeCrewInvite = ({ code, name }, { by, byName }) => ({
  code, name: cleanCrewName(name) || code, by, byName: byName || '', joined: { [by]: code },
});

/** The node repaired, with `joined` as a list of player ids, or null when there is no invite. */
export function normalizeCrewInvite(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.code !== 'string' || !CREW_CODE_RE.test(raw.code)) return null;
  const joined = raw.joined && typeof raw.joined === 'object' ? raw.joined : {};
  return {
    code: raw.code,
    name: cleanCrewName(typeof raw.name === 'string' ? raw.name : '') || raw.code,
    by: typeof raw.by === 'string' ? raw.by : '',
    byName: typeof raw.byName === 'string' ? raw.byName : '',
    joined: Object.keys(joined).filter((id) => joined[id] === raw.code),
  };
}
