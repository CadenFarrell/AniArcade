import { useMemo, useState } from 'react';
import { ListBadge, LobbyImport, PlayerRoster, RoomCode } from '../../../shared/components/Lobby';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import { useGamePrefs } from '../../../shared/hooks/useGamePrefs';
import { useRepublishProfile } from '../../../shared/hooks/useRepublishProfile';
import { usePackBackfill } from '../../../shared/hooks/usePackBackfill';
import AniRankSettings from './AniRankSettings';
import AxisPicker from './AxisPicker';
import FormatOption from './FormatOption';
import { useCustomPrompts } from '../hooks/useCustomPrompts';
import { eligibleItems, opinionPoolCounts, popularItems } from '../utils/deck';
import { DEFAULT_PREFS, axisIdOf, resolveSavedAxis } from '../prefs';
import { AXES, axisForPopular, getAxis, popularAllows } from '../axes';
import { usePopularShowList } from '../hooks/usePopularShowList';
import { POOLS } from '../../../shared/showGuess/popularPool';
import SettingHelp from '../../../shared/components/SettingHelp';
import { BOARD_SIZE } from '../rules';
import LobbySettings, { HostNote } from '../../../shared/components/LobbySettings';
import { useLobbySettings } from '../../../shared/hooks/useLobbySettings';
import SetupLayout, { StartBar } from '../../../shared/components/SetupLayout';
import descriptor from '../index';
import { Banner, Button, Card, Field, Select } from '../../../shared/ui';

// Everything a guest reads: the saved options, plus the mode's name.
const SHARED_PREFS = { ...DEFAULT_PREFS, axisLabel: '' };

// The online lobby. The room code, roster, list import and guest wait card are
// shared/components/Lobby.jsx; what lives here is AniRank's own host-only
// settings, its Start gates and Start.
export default function OnlineLobby({ room }) {
  // Prompts before the axis state: only an id is remembered, and turning that
  // back into a spec means looking it up among them. Same order as AniRankSetup.
  const { prompts, savePrompt, deletePrompt } = useCustomPrompts();
  const { prefs, savePrefs, resetPrefs } = useGamePrefs('anirank', DEFAULT_PREFS);
  const [ownPool, setPool] = useState(prefs.pool);
  const [ownSharedOnly, setSharedOnly] = useState(prefs.sharedOnly);
  const [ownShowsOff, setShowsOff] = useState(prefs.showsOff);
  // An axis SPEC — a string for a built-in, the stored prompt object for a
  // custom one. The object is the whole point online: a guest has never seen the
  // host's prompt text, so the definition has to ride into the room with it.
  const savedAxis = resolveSavedAxis(prefs.axisId, prompts);
  const [ownAxis, setAxis] = useState(savedAxis);
  const [ownScoring, setScoring] = useState(prefs.scoring);
  const [ownRounds, setRounds] = useState(prefs.rounds);
  // Saved `blind` only counts if the axis came back too — see AniRankSetup.
  const [ownBlind, setBlind] = useState(
    () => (axisIdOf(savedAxis) === prefs.axisId ? prefs.blind : getAxis(savedAxis).defaultBlind)
  );
  const [ownFormat, setFormat] = useState(prefs.format);

  const remembered = {
    pool: ownPool, sharedOnly: ownSharedOnly, showsOff: ownShowsOff, scoring: ownScoring,
    blind: ownBlind, format: ownFormat, rounds: ownRounds, axisId: axisIdOf(ownAxis),
  };
  // What this room will play: these on the host's phone, the host's on a
  // guest's. The mode's name goes along, since a prompt the host wrote is on
  // their phone alone and its id means nothing here.
  const shown = useLobbySettings(room, { ...remembered, axisLabel: getAxis(ownAxis).label }, SHARED_PREFS);
  const { pool, sharedOnly, showsOff, scoring, blind, format, rounds } = shown;
  const axis = room.isHost ? ownAxis : resolveSavedAxis(shown.axisId, []);

  // Picking a mode resets how it is dealt to that mode's default — see the same
  // handler in AniRankSetup.
  const handleAxisChange = (spec) => {
    setAxis(spec);
    setBlind(getAxis(spec).defaultBlind);
  };

  // Online offers TWO formats where local offers three. Building a list is solo
  // and takes an hour, so the room's version of the tier half is publish-and-
  // compare rather than a builder — which means the S–D-vs-1..N choice has
  // nothing to act on here. Flipping into this half therefore restores whichever
  // tier format is remembered rather than picking one, so using the lobby never
  // silently rewrites a choice only the local builder can express.
  // "Any popular show" is rounds of facts only (axes.js popularAllows), as in
  // AniRankSetup: picking it leaves the comparison and any opinion mode.
  const popular = pool === 'popular';
  const comparing = !popular && format !== 'round';
  const handlePoolChange = (next) => {
    setPool(next);
    if (next === 'popular') {
      setFormat('round');
      if (!popularAllows(axis)) handleAxisChange(axisForPopular(axis));
    }
  };
  const savedTierFormat = prefs.format !== 'round' ? prefs.format : 'tiers';

  // The settings card reports every change as (key, value); the axis-coupled
  // state stays here, because an axis change resets `blind`.
  const changeSetting = (key, value) => {
    if (key === 'sharedOnly') setSharedOnly(value);
    else if (key === 'showsOff') setShowsOff(value);
    else if (key === 'blind') setBlind(value);
    else if (key === 'scoring') setScoring(value);
    else if (key === 'rounds') setRounds(value);
  };

  const applyDefaults = () => {
    setPool(DEFAULT_PREFS.pool);
    setSharedOnly(DEFAULT_PREFS.sharedOnly);
    setShowsOff(DEFAULT_PREFS.showsOff);
    setScoring(DEFAULT_PREFS.scoring);
    setRounds(DEFAULT_PREFS.rounds);
    setFormat(DEFAULT_PREFS.format);
    handleAxisChange(DEFAULT_PREFS.axisId);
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

  const resolved = getAxis(axis);
  const noun = resolved.items === 'characters' ? 'characters' : 'shows';
  // Counted for every axis so the picker can show which modes this room can
  // actually play — a fact axis reads 0 until someone re-imports their list.
  // Custom prompts share two pool counts; see the same memo in AniRankSetup.
  // The popular pool's shows, for its counts (the host's device only).
  const popularList = usePopularShowList(popular && room.isHost);
  const counts = useMemo(() => {
    // As AniRankSetup: the pack's shows; its characters are sampled at the deal.
    if (popular) {
      return Object.fromEntries(AXES.filter((a) => popularAllows(a.id)).map((a) => [
        a.id, a.items === 'characters' || !popularList ? null : popularItems(popularList, a).length,
      ]));
    }
    // Comparing tier lists ignores the show pick (prefs.js), so its counts do too.
    const off = comparing ? [] : showsOff;
    const pools = opinionPoolCounts(active, { sharedOnly, showsOff: off });
    return {
      ...Object.fromEntries(
        AXES.map((a) => [a.id, eligibleItems(active, { axis: a, sharedOnly, showsOff: off }).length])
      ),
      ...Object.fromEntries(prompts.map((p) => [p.id, pools[p.items]])),
    };
  }, [active, sharedOnly, showsOff, comparing, prompts, popular, popularList]);

  // null: not countable before the deal (the popular pool loading, or its characters).
  const eligible = popular ? counts[resolved.id] ?? null : counts[resolved.id] ?? 0;
  const enough = eligible == null || eligible >= BOARD_SIZE;
  // Comparing has no deck to fill and no answer key, so the only requirement is
  // somebody to compare with. It does not gate on anyone having a list either:
  // publishing happens after Start, and a lobby that refused to open because
  // nobody had built one yet would be unopenable for a room where everyone
  // intends to build one.
  const canStart = comparing
    ? active.length >= 2
    : active.length >= 2 && (popular || everyoneHasShows) && enough;

  const status = !room.isHost ? `Waiting for ${room.hostName || 'the host'} to start.`
    : active.length < 2 ? 'Waiting for more players to join.'
      : comparing ? `${active.length} players · everyone picks a list to send after Start`
        : !popular && !everyoneHasShows ? 'Every player needs an anime list — or play “Any popular show”.'
          : !enough ? `Need ${BOARD_SIZE} ${noun} — found ${eligible}.`
            : `${active.length} players${eligible != null ? ` · ${eligible} ${noun} to draw from` : ''}${!popular && sharedOnly ? ' (shared)' : ''}`;

  return (
    <SetupLayout
      game={descriptor}
      tagline={comparing ? 'Compare the tier lists you built' : 'Ten cards, one board, best at the top'}
      aside={<RoomCode code={room.roomCode} />}
      left={(
        <>
          <PlayerRoster
            room={room}
            players={players}
            active={active}
            statuses={statuses}
            tone="amber"
            badgeFor={(p) => <ListBadge count={showCount(p)} />}
          />
          <LobbyImport needed={!popular} />
          {room.isHost && !comparing && !popular && active.length >= 2 && !everyoneHasShows && (
            <Banner tone="warning" className="mb-4">
              Every player needs an anime list — or switch Cards from to &ldquo;Any popular show&rdquo;.
            </Banner>
          )}
          {room.isHost && !comparing && active.length >= 2 && (popular || everyoneHasShows) && !enough && (
            <Banner tone="warning" className="mb-4">
              Need {BOARD_SIZE} {noun} to fill a board — found {eligible}.
              {popular ? ' Pick another mode.' : resolved.kind === 'fact'
                ? ' This mode needs AniList stats that older saved profiles don’t carry — everyone should refresh their list above.'
                : sharedOnly ? ` Turn off “Shared ${noun} only”, or import matching titles.` : ''}
            </Banner>
          )}
        </>
      )}
      right={(
        <LobbySettings room={room}>
          {/* Above the mode picker because it decides how much of the picker
              applies — the same order and the same reason as AniRankSetup. */}
          <Card title="Format" padding="lg" className="mb-6">
            <Field label="Cards from" htmlFor="anirank-pool" className="mb-2">
              <Select id="anirank-pool" value={pool} onChange={(e) => handlePoolChange(e.target.value)}>
                {POOLS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </Select>
            </Field>
            <SettingHelp className="mb-4">
              {popular
                ? 'Well-known shows and their main characters, watched or not. No list needed. Fact rounds only.'
                : POOLS.find((p) => p.id === pool)?.blurb}
            </SettingHelp>
            <div className="flex flex-col gap-2">
              <FormatOption
                active={!comparing}
                onClick={() => setFormat('round')}
                title="Round of ten"
                hint="Ten random cards, everyone ranks the same board, scored against an answer key."
              />
              {!popular && (
                <FormatOption
                  active={comparing}
                  onClick={() => setFormat(savedTierFormat)}
                  title="Compare tier lists"
                  hint="Everyone sends a list they already built, and the room sees where you agree."
                />
              )}
            </div>
          </Card>

          {/* None of the round options mean anything to a comparison: there is
              no deal to make blind, no answer key to score against, and each
              published list already carries the axis it was built with. An
              inert control is worse than an absent one — see AniRankSetup. */}
          {comparing ? (
            <Card padding="lg" className="mb-6">
              <p className="text-base text-fg-body">
                Lists are built in local play and saved to each player&rsquo;s own device.
                Start, and everyone picks one to send.
              </p>
              <HostNote className="mt-3 text-sm text-fg-subtle" />
              <SettingsFooter values={remembered} defaults={DEFAULT_PREFS} onReset={applyDefaults} />
            </Card>
          ) : (
            <>
              {/* A guest reads the one mode picked, not a page of the ones
                  that weren't. */}
              {room.isHost ? (
                <AxisPicker
                  value={axis}
                  onChange={handleAxisChange}
                  counts={active.length ? counts : undefined}
                  popularOnly={popular}
                  prompts={prompts}
                  onSavePrompt={savePrompt}
                  onDeletePrompt={deletePrompt}
                />
              ) : (
                <Card title="Mode" className="mb-6">
                  <p className="text-lg text-fg-strong">{shown.axisLabel}</p>
                </Card>
              )}
              {/* Never `tiering` here: this card renders only for a round, so it
                  always takes the round wording. */}
              <AniRankSettings
                values={{ sharedOnly, showsOff, blind, scoring, rounds }}
                popular={popular}
                players={active}
                axis={axis}
                onChange={changeSetting}
                noun={noun}
                remembered={remembered}
                onReset={applyDefaults}
                hostNote
              />
            </>
          )}
        </LobbySettings>
      )}
      start={(
        <StartBar status={status} ready={room.isHost && canStart}>
          {room.isHost && (
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                savePrefs(remembered);
                const settings = { pool, sharedOnly, showsOff, axis, scoring, blind, format: popular ? 'round' : format, rounds };
                if (comparing) room.startCompare(settings);
                else room.startGame(settings);
              }}
              disabled={!canStart}
            >
              {comparing ? 'Open the comparison' : 'Start Game'}
            </Button>
          )}
        </StartBar>
      )}
    />
  );
}
