import { useState } from 'react';
import { useProfileStore } from '../../../shared/context/profileContext';
import ListImport from '../../../shared/components/ListImport';
import { LocalRoster } from '../../../shared/components/PlayerSlots';
import ProfilePicker from '../../../shared/components/ProfilePicker';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import SetupLayout, { StartBar } from '../../../shared/components/SetupLayout';
import { useAutoSeat } from '../../../shared/hooks/useAutoSeat';
import { useGamePrefs } from '../../../shared/hooks/useGamePrefs';
import { usePackBackfill } from '../../../shared/hooks/usePackBackfill';
import AniFrameSettings from './AniFrameSettings';
import { useStillsIndex } from '../../../shared/hooks/useStillsIndex';
import { framePool } from '../deal';
import { DEFAULT_PREFS } from '../prefs';
import { TAGLINE } from '../copy';
import descriptor from '../index';
import { Banner, Button } from '../../../shared/ui';

export default function AniFrameSetup({ onStart, preparing, progress, error, onBack }) {
  const { activeId, saveProfile } = useProfileStore();
  // The couch you last started any game with is already seated
  // (shared/utils/autoSeat.js); the picker adds the rest.
  const { seat, remember } = useAutoSeat('aniframe', 1);
  const [players, setPlayers] = useState(seat);
  // An old list's missing stats (popularity, year) repaired from the fact pack,
  // since the popularity and year dials read them.
  usePackBackfill((p) => setPlayers((prev) => prev.map((x) => (x.id === p.id ? p : x))));
  const [showPicker, setShowPicker] = useState(false);
  const [importTarget, setImportTarget] = useState(null);
  const { prefs, savePrefs, resetPrefs } = useGamePrefs('aniframe', DEFAULT_PREFS);
  const [settings, setSettings] = useState(prefs);
  const index = useStillsIndex();

  const applyDefaults = () => {
    setSettings(DEFAULT_PREFS);
    resetPrefs();
  };

  const handleImported = (merged) => {
    saveProfile(merged);
    setPlayers((prev) => prev.map((p) => (p.id === merged.id ? merged : p)));
    setImportTarget(null);
  };

  const popular = settings.pool === 'popular';
  const everyoneHasShows = players.every((p) => (p.animeList || []).length > 0);
  const inPlay = index ? framePool(players, settings, index).length : null;
  // A pack that failed to load does not block Start: the deal fetches it
  // again, and says so in words if it still cannot.
  const canStart = players.length >= 1 && (popular || everyoneHasShows) && inPlay !== 0 && !preparing;

  const status = preparing && progress
    ? `Loading frames… ${progress.done}/${progress.total}`
    : players.length === 0 ? 'Seat at least one player.'
      : !popular && !everyoneHasShows ? 'Everyone needs an anime list — or play “Any popular show”.'
        : index === undefined ? 'Loading the frames…'
          : inPlay === 0 ? 'No shows with frames in play.'
            : `${players.length} player${players.length === 1 ? '' : 's'}${inPlay != null ? ` · ${inPlay} show${inPlay === 1 ? '' : 's'} in play` : ''}`;

  const left = (
    <>
      <LocalRoster
        players={players}
        activeId={activeId}
        disabled={preparing}
        onAdd={() => setShowPicker(true)}
        onImport={setImportTarget}
        onRemove={(id) => setPlayers((prev) => prev.filter((x) => x.id !== id))}
        onUpdate={(p) => setPlayers((prev) => prev.map((x) => (x.id === p.id ? p : x)))}
      />

      {!popular && players.length > 1 && settings.sharedOnly && inPlay === 0 && (
        <Banner tone="warning" className="mb-4">
          No shows in common have frames — turn off &ldquo;Shared shows only&rdquo; under Shows,
          or play &ldquo;Any popular show&rdquo;.
        </Banner>
      )}
      {!popular && !everyoneHasShows && players.length > 0 && (
        <Banner tone="warning" className="mb-4">
          Everyone needs an anime list — tap a player to import theirs, or switch The frames to &ldquo;Any popular show&rdquo;.
        </Banner>
      )}
      {error && <Banner tone="danger" className="mb-4">{error}</Banner>}
    </>
  );

  return (
    <>
      <SetupLayout
        game={descriptor}
        tagline={TAGLINE}
        onBack={onBack}
        left={left}
        right={(
          <>
            <AniFrameSettings
              players={players}
              values={settings}
              index={index}
              local
              disabled={preparing}
              onChange={(key, value) => setSettings((s) => ({ ...s, [key]: value }))}
            />
            <SettingsFooter values={settings} defaults={DEFAULT_PREFS} onReset={applyDefaults} />
          </>
        )}
        start={(
          <StartBar status={status} ready={canStart}>
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                savePrefs(settings);
                remember(players);
                onStart({ players, ...settings });
              }}
              disabled={!canStart}
            >
              {preparing ? 'Preparing…' : 'Start Game'}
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
