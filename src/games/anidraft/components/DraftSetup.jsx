import { useMemo, useState } from 'react';
import { useProfileStore } from '../../../shared/context/profileContext';
import ListImport from '../../../shared/components/ListImport';
import { LocalRoster } from '../../../shared/components/PlayerSlots';
import ProfilePicker from '../../../shared/components/ProfilePicker';
import SetupLayout, { StartBar } from '../../../shared/components/SetupLayout';
import { useAutoSeat } from '../../../shared/hooks/useAutoSeat';
import { useGamePrefs } from '../../../shared/hooks/useGamePrefs';
import { Banner, Button } from '../../../shared/ui';
import AniDraftSettings from './AniDraftSettings';
import RoleEditor, { OwnRolesBanner } from './RoleEditor';
import { useCustomRoles } from '../hooks/useCustomRoles';
import { deckRoles } from '../roles';
import { draftPool } from '../deal';
import { DEFAULT_PREFS, cleanPrefs } from '../prefs';
import { MAX_PLAYERS, MIN_PLAYERS, roundsFor } from '../rules';
import { TAGLINE, cardsNeeded, needsOwnRoles, setupStatus } from '../copy';
import descriptor from '../index';

// Local setup: the couch, seated before anyone taps (useAutoSeat), and one
// settings card. Every player is a team, so there is nothing else to arrange.
export default function DraftSetup({ onStart, onBack }) {
  const { activeId, saveProfile } = useProfileStore();
  // Capped, because the couch it seats may have come from a bigger game.
  const { seat, remember } = useAutoSeat(descriptor.id, MIN_PLAYERS, MAX_PLAYERS);
  const [players, setPlayers] = useState(seat);
  const [showPicker, setShowPicker] = useState(false);
  const [importTarget, setImportTarget] = useState(null);
  const { prefs, savePrefs, resetPrefs } = useGamePrefs(descriptor.id, DEFAULT_PREFS);
  const [settings, setSettings] = useState(() => cleanPrefs(prefs));
  const { roles: ownRoles, saveRole, deleteRole } = useCustomRoles();

  const ids = players.map((p) => p.id);
  const poolSize = useMemo(
    () => draftPool(players, settings.pool, settings.showsOff, settings.sharedOnly).length,
    [players, settings.pool, settings.showsOff, settings.sharedOnly],
  );
  const { status, ready } = setupStatus({ count: players.length, settings, poolSize, ownRoles: ownRoles.length });
  const fewOwn = needsOwnRoles(settings, ownRoles.length);
  const rounds = roundsFor(settings.rounds, players.length);
  const short = players.length >= MIN_PLAYERS && poolSize < cardsNeeded(players.length, rounds, settings.dealFrom);

  const handleImported = (merged) => {
    saveProfile(merged);
    setPlayers((prev) => prev.map((p) => (p.id === merged.id ? merged : p)));
    setImportTarget(null);
  };

  return (
    <>
      <SetupLayout
        game={descriptor}
        tagline={TAGLINE}
        onBack={onBack}
        left={(
          <>
            <LocalRoster
              players={players}
              minPlayers={MIN_PLAYERS}
              activeId={activeId}
              onAdd={() => setShowPicker(true)}
              onImport={setImportTarget}
              onRemove={(id) => setPlayers((prev) => prev.filter((x) => x.id !== id))}
              onUpdate={(p) => setPlayers((prev) => prev.map((x) => (x.id === p.id ? p : x)))}
            />
            {short && (
              <Banner tone="warning" className="mb-4">
                These lists hold too few characters for this game. Tap a player’s face to
                add or update their list{rounds > 1 ? ', play fewer rounds' : ''}{settings.sharedOnly ? ', or turn off “Shared characters only” (More settings)' : settings.pool === 'main' ? ', or let anyone on the lists come up (More settings)' : ''}.
              </Banner>
            )}
          </>
        )}
        right={(
          <>
            <AniDraftSettings
              values={settings}
              players={players}
              ownRoles={ownRoles.length}
              onChange={(key, value) => setSettings((s) => ({ ...s, [key]: value }))}
              onReset={() => { setSettings({ ...DEFAULT_PREFS }); resetPrefs(); }}
            />
            {fewOwn && <OwnRolesBanner count={ownRoles.length} />}
            {settings.mode !== 'build' && <RoleEditor roles={ownRoles} onSave={saveRole} onDelete={deleteRole} />}
          </>
        )}
        start={(
          <StartBar status={status} ready={ready}>
            <Button
              variant="primary"
              size="lg"
              disabled={!ready}
              onClick={() => {
                // Everything this card shows. The clock is online's alone, and
                // `settings` came from the saved prefs, so it is unchanged here.
                savePrefs(settings);
                remember(players);
                // The written roles go in with the game (roles.js, "Written
                // roles"), so a later edit here cannot change a game mid-play.
                onStart({ players, settings: { ...settings, customRoles: deckRoles(settings.roleDeck, ownRoles) } });
              }}
            >
              Start Game
            </Button>
          </StartBar>
        )}
      />

      {showPicker && (
        <ProfilePicker
          mode="add"
          excludeIds={ids}
          onPick={(profile) => setPlayers((prev) => [...prev, profile])}
          onClose={() => setShowPicker(false)}
        />
      )}
      {importTarget && (
        <ListImport profile={importTarget} onClose={() => setImportTarget(null)} onImported={handleImported} />
      )}
    </>
  );
}
