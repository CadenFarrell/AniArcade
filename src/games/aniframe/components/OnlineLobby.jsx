import { useState } from 'react';
import { ListBadge, LobbyImport, PlayerRoster, RoomCode } from '../../../shared/components/Lobby';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import LobbySettings, { HostNote } from '../../../shared/components/LobbySettings';
import { useLobbySettings } from '../../../shared/hooks/useLobbySettings';
import SetupLayout, { StartBar } from '../../../shared/components/SetupLayout';
import { useGamePrefs } from '../../../shared/hooks/useGamePrefs';
import { useRepublishProfile } from '../../../shared/hooks/useRepublishProfile';
import { usePackBackfill } from '../../../shared/hooks/usePackBackfill';
import AniFrameSettings from './AniFrameSettings';
import { framePool } from '../deal';
import { DEFAULT_PREFS } from '../prefs';
import { TAGLINE } from '../copy';
import descriptor from '../index';
import { Banner, Button } from '../../../shared/ui';

// The online lobby. The room code, roster, list import and guest wait card are
// shared/components/Lobby.jsx; the settings are the card AniFrameSetup renders.
// Whoever presses Start deals the round, and their settings apply to everyone.
// `index` is the stills pack's index (OnlineGame loads it once for the room).
export default function OnlineLobby({ room, index }) {
  // One saved set shared with AniFrameSetup.
  const { prefs, savePrefs, resetPrefs } = useGamePrefs('aniframe', DEFAULT_PREFS);
  const [own, setSettings] = useState(prefs);
  // What this room will play: these on the host's phone, the host's on a guest's.
  const settings = useLobbySettings(room, own, DEFAULT_PREFS);

  const applyDefaults = () => {
    setSettings(DEFAULT_PREFS);
    resetPrefs();
  };

  const players = room.players ?? [];
  const me = players.find((p) => p.id === room.myPlayerId) ?? null;
  const hostName = players.find((p) => p.id === room.hostId)?.name ?? '';

  // Everything that gates Start counts only the players actually here. A ghost
  // left behind by a closed tab has no anime list, and counting them would
  // block Start for everyone present with no way to clear it.
  const active = room.activePlayers ?? players;
  const statuses = room.playerStatuses ?? {};

  // Pushes a list imported after joining back up to the room; see the hook.
  useRepublishProfile(room, me);
  // Repairs an old list's missing stats from the fact pack; the republish
  // above then carries the repair into the room.
  usePackBackfill();

  const popular = settings.pool === 'popular';
  const showCount = (p) => (p.animeList || []).length;
  const everyoneHasShows = active.every((p) => showCount(p) > 0);
  const eligible = index ? framePool(active, settings, index).length : null;
  // A pack that failed to load does not block Start: the deal fetches it again.
  const canStart = active.length >= 2 && (popular || everyoneHasShows) && eligible !== 0;

  const handleStart = () => {
    savePrefs(settings);
    // Always timed: the answer window is what zooms the frame out, and the
    // shared rules default an unnamed `timed` to off.
    room.startGame({ ...settings, timed: true });
  };

  const status = !room.isHost ? `Waiting for ${hostName || 'the host'} to start.`
    : active.length < 2 ? 'Waiting for more players to join.'
      : !popular && !everyoneHasShows ? 'Every player needs an anime list — or play “Any popular show”.'
        : eligible === 0 ? 'No shows with frames in play.'
          : `${active.length} players${eligible != null ? ` · ${eligible} show${eligible === 1 ? '' : 's'} in play` : ''}`;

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
            statuses={statuses}
            tone="rust"
            badgeFor={(p) => <ListBadge count={showCount(p)} />}
          />
          <LobbyImport needed={!popular} />
          {room.isHost && active.length >= 2 && !popular && !everyoneHasShows && (
            <Banner tone="warning" className="mb-4">
              Every player needs an anime list — or switch The frames to &ldquo;Any popular show&rdquo;.
            </Banner>
          )}
          {room.isHost && active.length >= 2 && !popular && everyoneHasShows && settings.sharedOnly && eligible === 0 && (
            <Banner tone="warning" className="mb-4">
              No shows in common have frames — turn off &ldquo;Shared shows only&rdquo; under Shows, or play
              &ldquo;Any popular show&rdquo;.
            </Banner>
          )}
        </>
      )}
      right={(
        <LobbySettings room={room}>
          <>
            <AniFrameSettings
              players={active}
              values={settings}
              index={index}
              onChange={(key, value) => setSettings((s) => ({ ...s, [key]: value }))}
            />
            <HostNote className="rounded-md bg-canvas px-2 py-1 text-sm text-fg-subtle" />
            <SettingsFooter values={settings} defaults={DEFAULT_PREFS} onReset={applyDefaults} />
          </>
        </LobbySettings>
      )}
      start={(
        <StartBar status={status} ready={room.isHost && canStart}>
          {room.isHost && (
            <Button variant="primary" size="lg" onClick={handleStart} disabled={!canStart}>
              Start Game
            </Button>
          )}
        </StartBar>
      )}
    />
  );
}
