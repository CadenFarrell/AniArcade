import { useId, useState } from 'react';
import { useProfileStore } from '../context/profileContext';
import { onlineAvailable } from '../services/onlineAvailable';
import { storage } from '../services/storage';
import { FRIEND_NAME_MAX } from '../utils/friends';
import { renameCosts, renameProblem, renameProfile } from '../utils/renameProfile';
import { Banner, Button, Input, Label, Modal } from '../ui';

// A new name for a saved profile (utils/renameProfile.js does the moving).
//
// Only from the menu's list page, never in a game or a room: the id changes
// with the name, and a game on screen holds the old one. `games` is the menu's
// list, for the titles of what would be ended.
export default function RenameProfile({ profile, games, onRenamed, onClose }) {
  const { profiles, activeId, reloadProfiles } = useProfileStore();
  const [name, setName] = useState(profile.name);
  const [problem, setProblem] = useState(null);
  const titleId = useId();
  const inputId = useId();
  const problemId = useId();

  const costs = renameCosts(storage, profile.id, name);
  const titles = (ids) => ids.map((id) => games.find((g) => g.id === id)?.title ?? id).join(', ');

  const save = (e) => {
    e.preventDefault();
    const wrong = renameProblem(profiles, profile.id, name);
    if (wrong) { setProblem(wrong); return; }
    const id = renameProfile(storage, profile.id, name);
    if (!id) { setProblem('Couldn’t save the new name. This browser’s storage is full or blocked.'); return; }
    reloadProfiles();
    // Friends and groups know this device by its main profile's name. Their
    // lists are a courtesy: with no connection they keep the old one.
    if (onlineAvailable && profile.id === activeId) {
      import('../services/friends').then((m) => m.tellMyName(name)).catch(() => {});
    }
    onRenamed(id);
    // With only the capitals changed the id is the same, so the page does not remount.
    onClose();
  };

  return (
    <Modal onClose={onClose} width="sm" labelledBy={titleId}>
      <form onSubmit={save}>
        <h2 id={titleId} className="mb-4 font-display text-2xl font-bold leading-tight text-fg-strong">
          Rename {profile.name}
        </h2>
        <Label htmlFor={inputId}>New name</Label>
        <Input
          id={inputId}
          value={name}
          maxLength={FRIEND_NAME_MAX}
          onChange={(e) => { setName(e.target.value); setProblem(null); }}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? problemId : undefined}
          autoFocus
          autoComplete="off"
          className="text-lg"
        />
        {problem && <p id={problemId} role="alert" className="mt-2 text-sm font-bold text-pop-red">{problem}</p>}
        <p className="mt-3 text-sm text-fg-helper">The list, wins, achievements and tier lists all keep with the new name.</p>
        {(costs.paused.length > 0 || costs.rooms.length > 0) && (
          <Banner tone="warning" className="mt-4">
            {costs.paused.length > 0 && <p>This deletes the paused game in {titles(costs.paused)}.</p>}
            {costs.rooms.length > 0 && <p>This leaves the online room in {titles(costs.rooms)}.</p>}
          </Banner>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="secondary" sound="back" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">Save name</Button>
        </div>
      </form>
    </Modal>
  );
}
