import { useMemo, useState } from 'react';
import { ListBadge, LobbyImport, PlayerRoster, RoomCode } from '../../../shared/components/Lobby';
import { useGamePrefs } from '../../../shared/hooks/useGamePrefs';
import { useRepublishProfile } from '../../../shared/hooks/useRepublishProfile';
import { useStillsIndex } from '../../../shared/hooks/useStillsIndex';
import { popularShows } from '../../../shared/showGuess/popularPool';
import { usePackBackfill } from '../../../shared/hooks/usePackBackfill';
import ModePicker from './ModePicker';
import AniFakeSettings from './AniFakeSettings';
import { eligibleCharacters, fameReport } from '../utils/pool';
import { getFame } from '../fame';
import { DEFAULT_PREFS } from '../prefs';
import { minPool, MIN_PLAYERS } from '../rules';
import LobbySettings from '../../../shared/components/LobbySettings';
import { useLobbySettings } from '../../../shared/hooks/useLobbySettings';
import SetupLayout, { StartBar } from '../../../shared/components/SetupLayout';
import descriptor from '../index';
import { Banner, Button } from '../../../shared/ui';

// The online lobby. The room code, roster, list import and guest wait card are
// shared/components/Lobby.jsx; what lives here is AniFake's own host-only
// settings, its Start gates and Start.
export default function OnlineLobby({ room }) {
  // Shares one saved set with the local setup screen. This lobby offers a subset
  // of it (no talk mode), which is why savePrefs merges rather than replaces —
  // hosting a room must not wipe the settings only local play can reach.
  const { prefs, savePrefs, resetPrefs } = useGamePrefs('anifake', DEFAULT_PREFS);
  // ONE OBJECT, because it IS what leaves the host's device: a key missing from
  // it never reaches the room. No talkMode — see AniFakeSettings' `local`.
  const [own, setSettings] = useState(() => ({
    mode: prefs.mode,
    laps: prefs.laps,
    pool: prefs.pool,
    popularity: prefs.popularity,
    yearFrom: prefs.yearFrom,
    yearTo: prefs.yearTo,
    sharedOnly: prefs.sharedOnly,
    fame: prefs.fame,
    allowRedeal: prefs.allowRedeal,
    rounds: prefs.rounds,
    clueSeconds: prefs.clueSeconds,
    showsOff: prefs.showsOff,
  }));
  // What this room will play: these on the host's phone, the host's on a guest's.
  const settings = useLobbySettings(room, own, DEFAULT_PREFS);
  const change = (key, value) => setSettings((s) => ({ ...s, [key]: value }));
  const { mode, sharedOnly, fame, showsOff } = settings;

  const applyDefaults = () => {
    const { talkMode: _LOCAL_ONLY, ...online } = DEFAULT_PREFS;
    setSettings(online);
    resetPrefs();
  };

  const players = room.players ?? [];
  const me = players.find((p) => p.id === room.myPlayerId) ?? null;

  // Everything that gates Start counts only the players actually here: a ghost
  // left by a closed tab has no anime list, and counting it would block Start
  // for everyone present with no way to clear it.
  const active = room.activePlayers ?? players;
  const statuses = room.playerStatuses ?? {};

  // Pushes a list imported after joining back up to the room; see the hook.
  useRepublishProfile(room, me);
  // Repairs an old list's missing stats from the fact pack; the republish
  // above then carries the repair into the room.
  usePackBackfill();

  const showCount = (p) => (p.animeList || []).length;
  const everyoneHasShows = active.every((p) => showCount(p) > 0);

  // The entries, not just the count — the fame warning asks the same array
  // whether it carries any popularity data. See AniFakeSetup, its twin.
  const poolEntries = useMemo(
    () => eligibleCharacters(active, { sharedOnly, showsOff }),
    [active, sharedOnly, showsOff]
  );
  const eligible = poolEntries.length;
  const { famous } = fameReport(poolEntries, fame);
  // The bar is what the mode needs to deal, not a board size — see the note on
  // rules.minPool. Keyed on `mode` because switching to decoy raises it.
  const needed = minPool(mode);
  const enough = eligible >= needed;
  // "Any popular show", as in AniFakeSetup. The host's choice on every device;
  // only the host counts the shows, since only the host sets the dials.
  const popular = settings.pool === 'popular';
  const index = useStillsIndex(popular && room.isHost);
  const popularCount = useMemo(
    () => (index ? popularShows(index, settings).length : null),
    [index, settings]
  );
  const canStart = active.length >= MIN_PLAYERS
    && (popular ? popularCount !== 0 : everyoneHasShows && enough);

  const status = !room.isHost ? `Waiting for ${room.hostName || 'the host'} to start.`
    : active.length < MIN_PLAYERS ? `Waiting for players — this game needs ${MIN_PLAYERS}.`
      : popular ? (popularCount === 0 ? 'No popular shows from those years.'
        : `${active.length} players · ${popularCount == null ? 'any popular show' : `${popularCount} popular shows`}`)
      : !everyoneHasShows ? 'Every player needs an anime list — or play “Any popular show”.'
        : !enough ? `Not enough characters to deal — found ${eligible}.`
          // The host picks the level for the whole room, so the host is who
          // needs to see what it costs.
          : `${active.length} players · ${eligible} shared character${eligible === 1 ? '' : 's'}${
            famous > 0 ? ` · “${getFame(fame).label}” narrows it to ${famous}` : ''}`;

  return (
    <SetupLayout
      game={descriptor}
      tagline="Everyone knows the character. One of you is faking it."
      aside={<RoomCode code={room.roomCode} />}
      left={(
        <>
          <PlayerRoster
            room={room}
            players={players}
            active={active}
            statuses={statuses}
            tone="teal"
            badgeFor={(p) => <ListBadge count={showCount(p)} />}
            minPlayers={MIN_PLAYERS}
          />
          <LobbyImport needed={!popular} />
          {room.isHost && !popular && active.length >= MIN_PLAYERS && !everyoneHasShows && (
            <Banner tone="warning" className="mb-4">
              Every player needs an anime list, or switch Characters from to
              &ldquo;Any popular show&rdquo;.
            </Banner>
          )}
          {room.isHost && !popular && active.length >= MIN_PLAYERS && everyoneHasShows && !enough && (
            <Banner tone="warning" className="mb-4">
              {needed === 1
                ? 'Nobody has a character in common — found none.'
                : `Decoy mode needs ${needed} characters, so the fake can be handed a
                   different one — found ${eligible}.`}
              {sharedOnly ? ' Turn off “Shared characters only”, or import matching titles.' : ''}
            </Banner>
          )}
        </>
      )}
      right={(
        <LobbySettings room={room}>
          <>
            <ModePicker value={mode} onChange={(m) => change('mode', m)} />
            <AniFakeSettings
              values={settings}
              onChange={change}
              poolEntries={poolEntries}
              players={active}
              local={false}
              onReset={applyDefaults}
            />
          </>
        </LobbySettings>
      )}
      start={(
        <StartBar status={status} ready={room.isHost && canStart}>
          {room.isHost && (
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                savePrefs(settings);
                room.startGame(settings);
              }}
              disabled={!canStart}
            >
              Start Game
            </Button>
          )}
        </StartBar>
      )}
    />
  );
}
