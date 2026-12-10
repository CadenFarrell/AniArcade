import { useState } from 'react';
import { useProfileStore } from '../../../shared/context/profileContext';
import ProfilePicker from '../../../shared/components/ProfilePicker';
import { useAutoSeat } from '../../../shared/hooks/useAutoSeat';
import { useGamePrefs } from '../../../shared/hooks/useGamePrefs';
import { LocalRoster } from '../../../shared/components/PlayerSlots';
import SetupLayout, { StartBar } from '../../../shared/components/SetupLayout';
import { Banner, Button } from '../../../shared/ui';
import AniTagSettings from './AniTagSettings';
import CategoryEditor from './CategoryEditor';
import { useCustomCategories } from '../hooks/useCustomCategories';
import { NO_LIST_NEEDED } from '../help';
import { DEFAULT_PREFS, POOL_LABELS } from '../prefs';
import { MIN_PLAYERS } from '../rules';
import descriptor from '../index';

// Local setup.
//
// THE SHORTEST SETUP SCREEN IN THE ARCADE, and unlike AniWave's it is
// unconditionally short: there is no mode here that needs a card pool, so there
// is no list to count, no shared-only toggle and nobody to nag about importing.
// The banner saying so is the most important thing on the screen — a player
// arriving from AniGuess or AniTune assumes an anime list is required and will
// go and run an import before pressing Start if nothing tells them otherwise.
//
// THE SETTINGS CARD LIVES IN AniTagSettings, shared with the online lobby, for
// the reason stated there: it was the same hundred lines in both files.
export default function AniTagSetup({ onStart, onBack }) {
  const { activeId } = useProfileStore();
  const { prefs, savePrefs, resetPrefs } = useGamePrefs('anitag', DEFAULT_PREFS);
  const {
    categories, saveCategory, deleteCategory, restore, restoreAll,
  } = useCustomCategories();

  // The couch is seated already: last game's table, else enough to start — see
  // shared/utils/autoSeat.js.
  const { seat, remember } = useAutoSeat('anitag', MIN_PLAYERS);
  const [players, setPlayers] = useState(seat);
  const [showPicker, setShowPicker] = useState(false);
  // One object rather than five useStates, matching the lobby — see there.
  const [settings, setSettings] = useState(() => ({
    rounds: prefs.rounds,
    proposalCap: prefs.proposalCap,
    categoryPool: prefs.categoryPool,
    categorySource: prefs.categorySource,
    useCustom: prefs.useCustom,
    opinionCategories: prefs.opinionCategories,
  }));
  const change = (key, value) => setSettings((s) => ({ ...s, [key]: value }));

  const pool = POOL_LABELS[settings.categoryPool] ?? POOL_LABELS.characters;
  const enoughPlayers = players.length >= MIN_PLAYERS;

  const start = () => {
    // Only the keys this screen owns. writePrefs merges a partial, so anything
    // only the lobby offers survives untouched — see prefs.js.
    savePrefs(settings);
    remember(players);
    // The written categories are not handed over: the session reads them live,
    // because each is used once (see LocalSession).
    onStart({ players, ...settings });
  };

  const status = enoughPlayers
    ? `${players.length} players · no list needed`
    : `Needs ${MIN_PLAYERS} players — somebody has to be able to answer.`;

  return (
    <>
      <SetupLayout
        game={descriptor}
        tagline="Everyone can see your secret category but you. Name things until you work it out."
        onBack={onBack}
        left={(
          <>
            <Banner tone="info" className="mb-6">{NO_LIST_NEEDED}</Banner>
            {/* No list badge and no link (import) button, unlike every other
                setup screen in the arcade. Nothing here reads an anime list, so
                a warning about an empty one would be a warning about nothing —
                and would quietly contradict the banner. */}
            <LocalRoster
              players={players}
              minPlayers={MIN_PLAYERS}
              activeId={activeId}
              badgeFor={null}
              onAdd={() => setShowPicker(true)}
              onRemove={(id) => setPlayers((prev) => prev.filter((x) => x.id !== id))}
              onUpdate={(p) => setPlayers((prev) => prev.map((x) => (x.id === p.id ? p : x)))}
            />
            {players.length > 0 && !enoughPlayers && (
              <Banner tone="warning" className="mb-6">
                Needs {MIN_PLAYERS} players — somebody has to be able to answer.
              </Banner>
            )}
          </>
        )}
        right={(
          <>
            <AniTagSettings
              values={settings}
              onChange={change}
              playerCount={players.length}
              customCategories={categories}
              onReset={() => { setSettings({ ...DEFAULT_PREFS }); resetPrefs(); }}
            />
            <CategoryEditor
              categories={categories}
              onSave={saveCategory}
              onDelete={deleteCategory}
              onRestore={restore}
              onRestoreAll={restoreAll}
              noun={pool.noun}
            />
          </>
        )}
        start={(
          <StartBar status={status} ready={enoughPlayers}>
            <Button variant="primary" size="lg" disabled={!enoughPlayers} onClick={start}>
              Start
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
    </>
  );
}
