import { useEffect, useMemo, useRef, useState } from 'react';
import { ListBadge, LobbyImport, PlayerRoster, RoomCode } from '../../../shared/components/Lobby';
import LobbySettings from '../../../shared/components/LobbySettings';
import { useLobbySettings } from '../../../shared/hooks/useLobbySettings';
import SetupLayout, { StartBar } from '../../../shared/components/SetupLayout';
import { useGamePrefs } from '../../../shared/hooks/useGamePrefs';
import { useRepublishProfile } from '../../../shared/hooks/useRepublishProfile';
import { Button } from '../../../shared/ui';
import AniOutSettings from './AniOutSettings';
import ShortBanner from './ShortBanner';
import BoardEditor from './BoardEditor';
import { useCustomBoards } from '../hooks/useCustomBoards';
import { playableBoards } from '../boards';
import { fold } from '../connections';
import { dealGame } from '../deal';
import { DEFAULT_PREFS } from '../prefs';
import { TAGLINE, setupStatus } from '../copy';
import descriptor from '../index';

// The online lobby: the shared lobby pieces (code, roster, import, the guest's
// wait card) and the host's settings — the same card local setup renders. Only
// the host deals, so only the host's device runs the trial deal.
//
// CUSTOM BOARDS: every phone can build boards (the editor is shown to all, as
// AniTag's category editor is — a guest's board is content that reaches the
// table through them, not a setting they cannot apply). The host's settings
// say whether boards are wanted (room.setBoardsWanted); while they are, each
// guest publishes its own to the room for the host's deal (useOutRoom).
export default function OnlineLobby({ room, pack }) {
  const { prefs, savePrefs, resetPrefs } = useGamePrefs(descriptor.id, DEFAULT_PREFS);
  // ONE OBJECT, because it IS what leaves the host's device at Start.
  const [own, setSettings] = useState(prefs);
  // What this room will play: these on the host's phone, the host's on a guest's.
  const settings = useLobbySettings(room, own, DEFAULT_PREFS);

  const players = room.players ?? [];
  const me = players.find((p) => p.id === room.myPlayerId) ?? null;
  // Every gate counts the players actually here — a ghost left by a closed tab
  // has a list that would still count toward a pool nobody can play from.
  const active = room.activePlayers ?? players;
  useRepublishProfile(room, me);

  const { boards, saveBoard, deleteBoard } = useCustomBoards();
  const { isHost, boardsWanted, setBoardsWanted, publishBoards, tableBoards } = room;
  const wanted = settings.customBoards !== 'off';
  // The host tells the room whether its settings want boards.
  useEffect(() => {
    if (isHost) setBoardsWanted(wanted);
  }, [isHost, wanted, setBoardsWanted]);
  // A guest publishes its boards while they are wanted, and takes them down
  // when they stop being — written only on a change, never on every render.
  const publishedRef = useRef(null);
  useEffect(() => {
    if (isHost) return;
    const next = boardsWanted ? JSON.stringify(boards) : '[]';
    if (publishedRef.current === next) return;
    publishedRef.current = next;
    publishBoards(boardsWanted ? boards : []);
  }, [isHost, boardsWanted, boards, publishBoards]);

  // Everything the host's deal would draw from, each board with its seat.
  // `active` is a dependency because tableBoards reads the roster through a
  // ref: a guest leaving must drop their boards from the count.
  const dealBoards = useMemo(
    () => (isHost && wanted && active ? tableBoards(boards) : []),
    [isHost, wanted, tableBoards, boards, active],
  );
  const boardCount = playableBoards(dealBoards, settings.mode, active.map((p) => p.id)).length;

  const trial = useMemo(
    () => (room.isHost && active.length && pack.status !== 'loading'
      ? dealGame(active, settings, pack.pack, Math.random, { boards: dealBoards })
      : null),
    [room.isHost, active, settings, pack.status, pack.pack, dealBoards],
  );
  const gate = setupStatus({ count: active.length, trial, settings, packStatus: pack.status, online: true });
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
            tone="moss"
            badgeFor={(p) => <ListBadge count={(p.animeList || []).length} />}
          />
          <LobbyImport />
          {room.isHost && gate.short && <ShortBanner settings={settings} found={trial.found} online />}
        </>
      )}
      right={(
        <>
          <LobbySettings room={room}>
            <AniOutSettings
              values={settings}
              players={active}
              host
              boardCount={boardCount}
              onChange={(key, value) => setSettings((s) => ({ ...s, [key]: value }))}
              onReset={() => { setSettings({ ...DEFAULT_PREFS }); resetPrefs(); }}
            />
          </LobbySettings>
          {/* Online the author is this phone's seat, whatever profile the
              board was saved under — the room hook sets authorId by seat. */}
          <BoardEditor boards={boards} onSave={saveBoard} onDelete={deleteBoard} fixedAuthor={fold(me?.name ?? '')} />
          {!room.isHost && boardsWanted && boards.length > 0 && (
            <p className="-mt-3 mb-6 rounded-md bg-canvas px-2 py-1 text-sm text-fg-helper">Your boards are shared with the host for this game.</p>
          )}
        </>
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
                room.startGame(settings, pack.pack, boards);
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
