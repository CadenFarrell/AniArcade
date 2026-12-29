import { useMemo, useState } from 'react';
import { ListBadge, LobbyImport, PlayerRoster, RoomCode } from '../../../shared/components/Lobby';
import LobbySettings from '../../../shared/components/LobbySettings';
import { useLobbySettings } from '../../../shared/hooks/useLobbySettings';
import SetupLayout, { StartBar } from '../../../shared/components/SetupLayout';
import { useGamePrefs } from '../../../shared/hooks/useGamePrefs';
import { useRepublishProfile } from '../../../shared/hooks/useRepublishProfile';
import { Button } from '../../../shared/ui';
import AniSketchSettings from './AniSketchSettings';
import { sketchPool } from '../deal';
import { DEFAULT_PREFS, cleanPrefs } from '../prefs';
import { ONLINE_MIN_PLAYERS } from '../rules';
import { TAGLINE, setupStatus } from '../copy';
import descriptor from '../index';

// The online lobby: the shared lobby pieces (code, roster, import, the guest's
// wait card), the host's settings and Start. Every offer is dealt from the
// room's copies of the lists, so a guest's list counts the moment it lands.
export default function OnlineLobby({ room }) {
  const { prefs, savePrefs, resetPrefs } = useGamePrefs(descriptor.id, DEFAULT_PREFS);
  // ONE OBJECT, because it IS what leaves the host's device at Start.
  const [own, setSettings] = useState(() => cleanPrefs(prefs));
  // What this room will play: these on the host's phone, the host's on a guest's.
  const settings = useLobbySettings(room, own, DEFAULT_PREFS);

  const players = room.players ?? [];
  const me = players.find((p) => p.id === room.myPlayerId) ?? null;
  // Every gate counts the players actually here.
  const active = room.activePlayers ?? players;
  useRepublishProfile(room, me);

  // Memoized: a few thousand characters folded, and a lobby redraws on every tap
  // anybody makes. `active` keeps its identity until the table changes (useRoomCore).
  const poolSize = useMemo(
    () => sketchPool(active, settings.showsOff).length,
    [active, settings.showsOff],
  );
  const gate = setupStatus({ count: active.length, settings, poolSize, online: true });
  const status = room.isHost ? gate.status : `Waiting for ${room.hostName || 'the host'} to start.`;

  return (
    <SetupLayout
      game={descriptor}
      tagline={TAGLINE}
      aside={<RoomCode code={room.roomCode} />}
      left={(
        <>
          <PlayerRoster
            room={room}
            players={players}
            active={active}
            statuses={room.playerStatuses ?? {}}
            tone="cyan"
            badgeFor={(p) => <ListBadge count={(p.animeList || []).length} />}
            minPlayers={ONLINE_MIN_PLAYERS}
          />
          <LobbyImport />
        </>
      )}
      right={(
        <LobbySettings room={room}>
          <AniSketchSettings
            values={settings}
            players={active}
            host
            playerCount={active.length}
            onChange={(key, value) => setSettings((s) => ({ ...s, [key]: value }))}
            onReset={() => { setSettings({ ...DEFAULT_PREFS }); resetPrefs(); }}
          />
        </LobbySettings>
      )}
      start={(
        <StartBar status={status} ready={room.isHost && gate.ready}>
          {room.isHost && (
            <Button
              variant="primary"
              size="lg"
              disabled={!gate.ready}
              onClick={() => {
                savePrefs(settings);
                room.startGame(settings);
              }}
            >
              Start Game
            </Button>
          )}
        </StartBar>
      )}
    />
  );
}
