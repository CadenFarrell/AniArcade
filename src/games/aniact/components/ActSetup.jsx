import { useMemo, useState } from 'react';
import { useProfileStore } from '../../../shared/context/profileContext';
import ListImport from '../../../shared/components/ListImport';
import { LocalRoster } from '../../../shared/components/PlayerSlots';
import ProfilePicker from '../../../shared/components/ProfilePicker';
import SetupLayout, { StartBar } from '../../../shared/components/SetupLayout';
import TeamsCard from '../../../shared/components/teams/TeamsCard';
import { useAutoSeat } from '../../../shared/hooks/useAutoSeat';
import { useGamePrefs } from '../../../shared/hooks/useGamePrefs';
import { splitTeams } from '../../../shared/utils/teams';
import { Button } from '../../../shared/ui';
import AniActSettings from './AniActSettings';
import SetupProblem from './SetupProblem';
import { actPool } from '../deal';
import { DEFAULT_PREFS, cleanPrefs, kindsOf } from '../prefs';
import { MIN_PLAYERS, MIN_TEAM } from '../rules';
import { TAGLINE, setupStatus } from '../copy';
import descriptor from '../index';

// Local setup: the couch, seated before anyone taps (useAutoSeat), the shared
// teams card under the roster, and one settings card. A player nobody has
// moved joins the smaller team, so a table that ignores the card starts even.
export default function ActSetup({ onStart, onBack }) {
  const { activeId, saveProfile } = useProfileStore();
  const { seat, remember } = useAutoSeat(descriptor.id, MIN_PLAYERS);
  const [players, setPlayers] = useState(seat);
  const [chosenTeam, setChosenTeam] = useState({});
  const [showPicker, setShowPicker] = useState(false);
  const [importTarget, setImportTarget] = useState(null);
  const { prefs, savePrefs, resetPrefs } = useGamePrefs(descriptor.id, DEFAULT_PREFS);
  const [settings, setSettings] = useState(() => cleanPrefs(prefs));

  const ids = players.map((p) => p.id);
  const teams = splitTeams(ids, chosenTeam);
  const poolSize = useMemo(
    () => actPool(players, { kinds: kindsOf(settings), showsOff: settings.showsOff }).length,
    [players, settings],
  );
  const { status, ready, problem } = setupStatus({ count: players.length, teams, settings, poolSize });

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
            {players.length > 0 && (
              <TeamsCard
                teams={teams}
                players={players}
                onMove={(id, team) => setChosenTeam((c) => ({ ...c, [id]: team }))}
                note={`Each team needs ${MIN_TEAM} players.`}
              />
            )}
            <SetupProblem problem={problem} />
          </>
        )}
        right={(
          <AniActSettings
            values={settings}
            teams={teams}
            players={players}
            onChange={(key, value) => setSettings((s) => ({ ...s, [key]: value }))}
            onReset={() => { setSettings({ ...DEFAULT_PREFS }); resetPrefs(); }}
          />
        )}
        start={(
          <StartBar status={status} ready={ready}>
            <Button
              variant="primary"
              size="lg"
              disabled={!ready}
              onClick={() => {
                savePrefs(settings);
                remember(players);
                onStart({ players, teams, settings });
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
