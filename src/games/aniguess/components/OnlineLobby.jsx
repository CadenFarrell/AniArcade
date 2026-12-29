import { useMemo, useState } from 'react';
import { ListBadge, LobbyImport, PlayerRoster, RoomCode } from '../../../shared/components/Lobby';
import { useGamePrefs } from '../../../shared/hooks/useGamePrefs';
import { useRepublishProfile } from '../../../shared/hooks/useRepublishProfile';
import { normalizeTitle } from '../../../shared/utils/ranking';
import { withoutShows } from '../../../shared/utils/showFilter';
import AniGuessSettings from './AniGuessSettings';
import { DEFAULT_PREFS } from '../prefs';
import LobbySettings from '../../../shared/components/LobbySettings';
import { useLobbySettings } from '../../../shared/hooks/useLobbySettings';
import SetupLayout, { StartBar } from '../../../shared/components/SetupLayout';
import descriptor from '../index';
import { Banner, Button } from '../../../shared/ui';

export default function OnlineLobby({ room }) {
  // Shares one saved set with PlayerSetup, which offers three more options than
  // this lobby does (the timer and talk mode). savePrefs merges rather than
  // replaces precisely so hosting a room cannot wipe those.
  const { prefs, savePrefs, resetPrefs } = useGamePrefs('aniguess', DEFAULT_PREFS);
  // ONE OBJECT, because it IS what leaves the host's device: a key missing from
  // it never reaches the room. No timer or talk mode — see AniGuessSettings'
  // `local`.
  const [own, setSettings] = useState(() => ({
    rounds: prefs.rounds,
    pool: prefs.pool,
    popularity: prefs.popularity,
    yearFrom: prefs.yearFrom,
    yearTo: prefs.yearTo,
    timerEnabled: prefs.timerEnabled,
    timerSeconds: prefs.timerSeconds,
    sharedShowsOnly: prefs.sharedShowsOnly,
    twoStepRandom: prefs.twoStepRandom,
    pointsPerPosition: prefs.pointsPerPosition,
    showsOff: prefs.showsOff,
  }));
  // What this room will play: these on the host's phone, the host's on a guest's.
  const settings = useLobbySettings(room, own, DEFAULT_PREFS);
  const change = (key, value) => setSettings((s) => ({ ...s, [key]: value }));
  const { sharedShowsOnly } = settings;

  const applyDefaults = () => {
    setSettings({
      rounds: DEFAULT_PREFS.rounds,
      pool: DEFAULT_PREFS.pool,
      popularity: DEFAULT_PREFS.popularity,
      yearFrom: DEFAULT_PREFS.yearFrom,
      yearTo: DEFAULT_PREFS.yearTo,
      timerEnabled: DEFAULT_PREFS.timerEnabled,
      timerSeconds: DEFAULT_PREFS.timerSeconds,
      sharedShowsOnly: DEFAULT_PREFS.sharedShowsOnly,
      twoStepRandom: DEFAULT_PREFS.twoStepRandom,
      pointsPerPosition: [...DEFAULT_PREFS.pointsPerPosition],
      showsOff: [],
    });
    resetPrefs();
  };

  const players = room.gameSession?.players ?? [];
  const me = players.find((p) => p.id === room.myPlayerId) ?? null;

  // Everything that gates Start counts only the players actually here. A ghost
  // left behind by a closed tab has no characters, and counting them would
  // block Start for everyone present with no way to clear it.
  const active = room.activePlayers ?? players;
  const statuses = room.playerStatuses ?? {};

  // Pushes a list imported after joining back up to the room; see the hook.
  useRepublishProfile(room, me);

  const charCount = (p) => p.animeList.reduce((s, a) => s + a.characters.length, 0);
  // Memoized: a few thousand characters folded, and a lobby redraws on every tap
  // anybody makes. `active` keeps its identity until the table changes (useRoomCore).
  const { allHaveChars, hasSharedAnime } = useMemo(() => {
    // Counted over the lists the show pick leaves, which is what can be dealt.
    const dealable = withoutShows(active, settings.showsOff);
    return {
      allHaveChars: dealable.every((p) => p.animeList.some((a) => a.characters.length > 0)),
      // Same guard local setup applies: with "shared shows only" on and no
      // overlapping titles there'd be nothing assignable once the game started.
      hasSharedAnime: dealable.length < 2 || dealable.some((p, i) =>
        dealable.some((other, j) => i !== j &&
          p.animeList.some((a) => other.animeList.some((o) => normalizeTitle(o.title) === normalizeTitle(a.title))))),
    };
  }, [active, settings.showsOff]);
  // "Any popular show" deals from the packs, so nobody needs a list.
  const popular = settings.pool === 'popular';
  const canStart = active.length >= 2 && (popular || (allHaveChars && (!sharedShowsOnly || hasSharedAnime)));

  const handleStart = () => {
    savePrefs(settings);
    room.handleStartGame({
      // Deal in the players actually here — the turn rotation and the character
      // pool are both built from this list.
      players: active,
      // Talk mode is local only (there is no hot seat online), so a remembered
      // one from local play must not leak in here.
      settings: { ...settings, talkMode: false },
    });
  };

  const status = !room.isHost ? `Waiting for ${room.hostName || 'the host'} to start.`
    : active.length < 2 ? 'Waiting for more players to join.'
      : popular ? `${active.length} players ready`
      : !allHaveChars ? 'Someone has no anime list yet.'
        : sharedShowsOnly && !hasSharedAnime ? 'No two players share a show.'
          : `${active.length} players ready`;

  return (
    <SetupLayout
      game={descriptor}
      tagline="The anime character guessing game"
      aside={<RoomCode code={room.roomCode} />}
      left={(
        <>
          <PlayerRoster
            room={room}
            players={players}
            active={active}
            statuses={statuses}
            tone="pink"
            badgeFor={(p) => <ListBadge count={charCount(p)} unit="chars" empty="No list" />}
          />
          <LobbyImport needed={!popular} />
          {room.isHost && !popular && active.length >= 2 && !allHaveChars && (
            <Banner tone="warning" className="mb-4">
              Someone has no anime list. They can add one, or you can change &ldquo;Characters from&rdquo; to
              &ldquo;Any popular show&rdquo;.
            </Banner>
          )}
          {room.isHost && !popular && active.length >= 2 && allHaveChars && sharedShowsOnly && !hasSharedAnime && (
            <Banner tone="warning" className="mb-4">
              No two players share a show. Turn off &ldquo;Shared shows only&rdquo; under More settings.
            </Banner>
          )}
        </>
      )}
      right={(
        <LobbySettings room={room}>
          <AniGuessSettings values={settings} players={active} onChange={change} local={false} onReset={applyDefaults} />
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
