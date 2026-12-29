import { useMemo, useState } from 'react';
import { ListBadge, LobbyImport, PlayerRoster, RoomCode } from '../../../shared/components/Lobby';
import LobbySettings from '../../../shared/components/LobbySettings';
import { useLobbySettings } from '../../../shared/hooks/useLobbySettings';
import SetupLayout, { StartBar } from '../../../shared/components/SetupLayout';
import { useGamePrefs } from '../../../shared/hooks/useGamePrefs';
import { useRepublishProfile } from '../../../shared/hooks/useRepublishProfile';
import { Button } from '../../../shared/ui';
import DodgeSettings from './DodgeSettings';
import JudgeCard from './JudgeCard';
import { buildIndex } from '../answers';
import { canDeal, hasRoot } from '../prompts';
import { RANDOM_JUDGE } from '../deal';
import { DEFAULT_PREFS, takesTurns } from '../prefs';
import { ONLINE_MIN_PLAYERS } from '../rules';
import { TAGLINE, setupStatus } from '../copy';
import descriptor from '../index';

// The online lobby: the shared lobby pieces (code, roster, import, the guest's
// wait card), the host's judge pick and settings — the same card local setup
// renders. Only the host starts, so only the host's device checks the deal.
export default function OnlineLobby({ room, pack }) {
  const { prefs, savePrefs, resetPrefs } = useGamePrefs(descriptor.id, DEFAULT_PREFS);
  // ONE OBJECT, because it IS what leaves the host's device at Start.
  const [own, setSettings] = useState(prefs);
  // What this room will play: these on the host's phone, the host's on a guest's.
  const settings = useLobbySettings(room, own, DEFAULT_PREFS);
  const [judge, setJudge] = useState(RANDOM_JUDGE);

  const players = room.players ?? [];
  const me = players.find((p) => p.id === room.myPlayerId) ?? null;
  // Every gate counts the players actually here.
  const active = room.activePlayers ?? players;
  useRepublishProfile(room, me);

  const dealable = useMemo(
    () => (room.isHost && active.length && pack.status !== 'loading' ? canDeal(buildIndex(active, pack.pack), active.length - 1) : true),
    [room.isHost, active, pack.status, pack.pack],
  );
  const rooted = useMemo(
    () => (room.isHost && settings.sharedOnly && active.length && pack.status !== 'loading'
      ? hasRoot(buildIndex(active, pack.pack), active.length, settings) : true),
    [room.isHost, active, settings, pack.status, pack.pack],
  );
  const judgeName = active.find((p) => p.id === judge)?.name ?? null;
  const gate = setupStatus({ count: active.length, dealable, rooted, settings, packStatus: pack.status, judgeName, online: true });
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
            tone="mauve"
            minPlayers={ONLINE_MIN_PLAYERS}
            badgeFor={(p) => <ListBadge count={(p.animeList || []).length} />}
          />
          {room.isHost && active.length > 0 && <JudgeCard players={active} value={judge} turns={takesTurns(settings)} onChange={setJudge} />}
          <LobbyImport />
        </>
      )}
      right={(
        <LobbySettings room={room}>
          <DodgeSettings
            values={settings}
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
              onClick={() => {
                savePrefs(settings);
                room.startGame(settings, judge);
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
