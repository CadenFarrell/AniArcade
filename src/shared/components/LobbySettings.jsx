import { ReadOnlyContext, useReadOnly } from '../context/readOnlyContext';
import { HostWaitCard } from './Lobby';

/**
 * A lobby's settings, for everyone in the room: the host's card as it always
 * was, and for a guest the same card to read, showing what the host has picked
 * (hooks/useLobbySettings.js). A guest used to see only "the host picks the
 * settings", and had to ask what they were about to play.
 *
 * One <fieldset disabled>, so every control in every game's card goes inert
 * without the card knowing: a new option cannot be left editable by mistake.
 * index.css keeps the disabled controls at full contrast here, because this is
 * something to read. The fold cannot be a button inside it (disabled too), so
 * MoreSettings draws a native <details> instead.
 */
export default function LobbySettings({ room, children }) {
  if (room.isHost) return children;
  // Nothing shared yet: a room whose host is on an older build, or the moment
  // before the first write lands.
  if (!room.lobbySettings?.value) return <HostWaitCard hostName={room.hostName} />;
  return (
    <ReadOnlyContext.Provider value>
      <fieldset disabled className="host-settings min-w-0">
        <legend className="mb-3 rounded-md bg-canvas px-2 py-1 text-sm text-fg-body">
          Settings, chosen by {room.hostName || 'the host'}
        </legend>
        {children}
      </fieldset>
    </ReadOnlyContext.Provider>
  );
}

/** The host's own card says whose rules these are; a guest's legend already does. */
export function HostNote({ className = 'mt-4 text-sm text-fg-subtle' }) {
  if (useReadOnly()) return null;
  return <p className={className}>You&apos;re the host. Your settings apply to everyone.</p>;
}
