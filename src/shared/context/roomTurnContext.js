import { createContext, useContext } from 'react';

// Who may move the room on, for HostNext: { isHost, hostName, hostId, myId,
// players, statuses, ready, markReady }. RoomShell provides it around every
// in-room screen. Null with no room: local play, where whoever holds the
// device presses Next.
export const RoomTurnContext = createContext(null);

export const useRoomTurn = () => useContext(RoomTurnContext);
