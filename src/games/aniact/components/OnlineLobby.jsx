import { useMemo, useState } from 'react';
import { ListBadge, LobbyImport, PlayerRoster, RoomCode } from '../../../shared/components/Lobby';
import LobbySettings from '../../../shared/components/LobbySettings';
import { useLobbySettings } from '../../../shared/hooks/useLobbySettings';
import SetupLayout, { StartBar } from '../../../shared/components/SetupLayout';
import TeamsCard from '../../../shared/components/teams/TeamsCard';
import { useGamePrefs } from '../../../shared/hooks/useGamePrefs';
import { useRepublishProfile } from '../../../shared/hooks/useRepublishProfile';
import { splitTeams } from '../../../shared/utils/teams';
import { Banner, Button } from '../../../shared/ui';
import AniActSettings from './AniActSettings';
import SetupProblem from './SetupProblem';
import { actPool } from '../deal';
import { DEFAULT_PREFS, cleanPrefs, kindsOf } from '../prefs';
import { MIN_PLAYERS, MIN_TEAM } from '../rules';
import { TAGLINE, setupStatus } from '../copy';
import descriptor from '../index';

// The online lobby: the shared lobby pieces (code, roster, import, the guest's
// settings), the teams card and Start. Each player moves themselves between
// teams; the host may move anyone. It says up front that the table has to see
// each other, because nothing in the app shows anyone acting.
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
  // Memoized: a few thousand characters folded, and a lobby redraws on every tap
  // anybody makes. `active` keeps its identity until the table changes (useRoomCore).
  const poolSize = useMemo(
    () => actPool(active, { kinds: kindsOf(settings), showsOff: settings.showsOff }).length,
    [active, settings],
  );
  useRepublishProfile(room, me);

  const teams = splitTeams(active.map((p) => p.id), room.lobby.teams);
  const gate = setupStatus({ count: active.length, teams, settings, poolSize, online: true });
  const status = room.isHost ? gate.status : `Waiting for ${room.hostName || 'the host'} to start.`;

  return (
    <SetupLayout
      game={descriptor}
      tagline={TAGLINE}
      aside={<RoomCode code={room.roomCode} />}
      left={(
        <>
          <Banner tone="info" className="mb-4">
            You need to see each other. Play in one room or on a video call.
          </Banner>
          <PlayerRoster
            room={room}
            players={players}
            active={active}
            statuses={room.playerStatuses ?? {}}
            tone="pine"
            badgeFor={(p) => <ListBadge count={(p.animeList || []).length} />}
            minPlayers={MIN_PLAYERS}
          />
          <LobbyImport />
          {active.length > 0 && (
            <TeamsCard
              teams={teams}
              players={active}
              youId={room.myPlayerId}
              canMove={(p) => room.isHost || p.id === room.myPlayerId}
              onMove={(id, team) => room.chooseTeam(id, team)}
              note={`Each team needs ${MIN_TEAM} players.`}
            />
          )}
          {room.isHost && <SetupProblem problem={gate.problem} />}
        </>
      )}
      right={(
        <LobbySettings room={room}>
          <AniActSettings
            values={settings}
            teams={teams}
            players={active}
            host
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
              onClick={() => { savePrefs(settings); room.startGame(settings); }}
            >
              Start Game
            </Button>
          )}
        </StartBar>
      )}
    />
  );
}
