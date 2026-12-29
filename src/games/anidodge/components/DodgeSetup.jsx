import { useMemo, useState } from 'react';
import { useProfileStore } from '../../../shared/context/profileContext';
import ListImport from '../../../shared/components/ListImport';
import { LocalRoster } from '../../../shared/components/PlayerSlots';
import ProfilePicker from '../../../shared/components/ProfilePicker';
import SetupLayout, { StartBar } from '../../../shared/components/SetupLayout';
import { useAutoSeat } from '../../../shared/hooks/useAutoSeat';
import { useGamePrefs } from '../../../shared/hooks/useGamePrefs';
import { Banner, Button } from '../../../shared/ui';
import DodgeSettings from './DodgeSettings';
import JudgeCard from './JudgeCard';
import { buildIndex } from '../answers';
import { canDeal, hasRoot } from '../prompts';
import { RANDOM_JUDGE } from '../deal';
import { DEFAULT_PREFS, takesTurns } from '../prefs';
import { MIN_PLAYERS } from '../rules';
import { TAGLINE, setupStatus } from '../copy';
import descriptor from '../index';

// Local setup: the couch, seated before anyone taps (useAutoSeat, at the
// game's minimum of three), the judge, and one settings card.
export default function DodgeSetup({ pack, onStart, onBack, error }) {
  const { activeId, saveProfile } = useProfileStore();
  const { seat, remember } = useAutoSeat(descriptor.id, MIN_PLAYERS);
  const [players, setPlayers] = useState(seat);
  const [judge, setJudge] = useState(RANDOM_JUDGE);
  const [showPicker, setShowPicker] = useState(false);
  const [importTarget, setImportTarget] = useState(null);
  const { prefs, savePrefs, resetPrefs } = useGamePrefs(descriptor.id, DEFAULT_PREFS);
  const [settings, setSettings] = useState(prefs);

  const dealable = useMemo(
    () => (players.length && pack.status !== 'loading' ? canDeal(buildIndex(players, pack.pack), players.length - 1) : true),
    [players, pack.status, pack.pack],
  );
  const rooted = useMemo(
    () => (settings.sharedOnly && players.length && pack.status !== 'loading'
      ? hasRoot(buildIndex(players, pack.pack), players.length, settings) : true),
    [players, settings, pack.status, pack.pack],
  );
  const judgeName = players.find((p) => p.id === judge)?.name ?? null;
  const { status, ready } = setupStatus({ count: players.length, dealable, rooted, settings, packStatus: pack.status, judgeName });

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
              activeId={activeId}
              minPlayers={MIN_PLAYERS}
              onAdd={() => setShowPicker(true)}
              onImport={setImportTarget}
              onRemove={(id) => setPlayers((prev) => prev.filter((x) => x.id !== id))}
              onUpdate={(p) => setPlayers((prev) => prev.map((x) => (x.id === p.id ? p : x)))}
            />
            {players.length > 0 && <JudgeCard players={players} value={judge} turns={takesTurns(settings)} onChange={setJudge} />}
            {error && <Banner tone="danger" className="mb-4">{error}</Banner>}
          </>
        )}
        right={(
          <DodgeSettings
            values={settings}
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
                onStart({ players, settings, judge });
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
          excludeIds={players.map((p) => p.id)}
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
