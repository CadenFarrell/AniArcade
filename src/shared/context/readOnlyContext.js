import { createContext, useContext } from 'react';

// True inside a guest's view of the host's settings (LobbySettings.jsx), where
// the card is to read. The pieces that only make sense to whoever can change
// it (the reset, the Detail switch, the host's note) ask this and leave.
export const ReadOnlyContext = createContext(false);
export const useReadOnly = () => useContext(ReadOnlyContext);
