import { useState } from 'react';
import { useProfileStore } from '../context/profileContext';
import { portraitFor } from '../utils/portrait';
import { summarizeProfiles } from '../utils/profileStats';
import AccountModal from './AccountModal';
import AccountRow from './AccountRow';
import ListImport from './ListImport';
import Portrait from './Portrait';
import PortraitPicker from './PortraitPicker';
import { Badge, Button, Icon, Input, Label, Modal } from '../ui';
import { useConfirm } from '../hooks/useConfirm';

// Pick who you are, once, for the whole arcade.
//
// Deliberately a *picker* and not another name box. Profile ids are folded
// names (profileIdFromName), so every screen that asked you to retype your name
// was one typo away from silently minting an empty profile that looked exactly
// like a lost AniList import. Choosing from a list cannot do that.
//
// Editing an anime list, or the name, is not in here: ListManager renders a full-height page,
// not a dialog, so the hub routes to it instead and this just asks for it.
//
// *Importing* one is, and the distinction is the shape rather than the topic:
// ListImport is already a dialog, so it can replace this one in place. "New
// profile" IS the import (ListImport with no profile makes one, named after the
// account): creating a profile used to dead-end on the menu with an empty list
// and a warning pill, and then became a name box followed by the import, where
// the name typed first had nothing to do with the username typed second. A
// profile with no list is still one link away, for a guest with no tracker.
//
// Two modes over one list, because the underlying question differs:
//
//   'main' — which profile *am I*. Writes activeId, so it is the identity every
//            online room sees. One at a time.
//   'add'  — who else is on the couch. Hands a profile back to a local setup
//            screen's roster via onPick and touches activeId not at all. This is
//            the whole reason ProfileProvider splits ensureProfile from
//            createProfile; 'add' must never displace your main profile.
//
// 'add' also hides delete: it is device-level housekeeping, and offering it
// mid-roster is how you lose a list by accident. And the character picker
// (each row's face, in 'main' mode): which character a profile wears is the
// profile's own setting, so it lives with the profile here as well as on the
// setup slots, where it is chosen for a game about to start.
export default function ProfilePicker({
  mode = 'main',
  excludeIds = [],
  onPick,
  onClose,
  onEditList,
  // 'main' mode only: open this profile's play record (the hub's RecordScreen).
  // Any profile, not just the main one — every profile seated at a local game
  // on this device is recorded, so a friend's record lives here too.
  onOpenRecord,
  // { code, title } when an invite link brought a player with no profile here
  // (RoomSetup). The picker is then the one thing between them and a friend's
  // room, and "Your profiles … pass-and-play" told them nothing about that.
  invite = null,
}) {
  const {
    profiles, activeId, selectProfile, createProfile, ensureProfile, saveProfile, removeProfile,
  } = useProfileStore();
  const [nameInput, setNameInput] = useState('');
  const [creating, setCreating] = useState(false);
  // "Delete <name>?" — a dialog over this one, rendered beside it rather than
  // inside its panel (Modal's root scrolls, and a fixed dialog inside it would
  // scroll away with the list). useDialogLayer gives Escape to the top one.
  const { ask, dialog } = useConfirm();
  // The import that is open: 'new' for a new profile, or the profile it is for.
  const [importing, setImporting] = useState(null);
  // The profile whose character is being chosen. Its picker replaces this
  // dialog the way the import does, and closing it comes back here.
  const [faceFor, setFaceFor] = useState(null);

  // Google sign-in, which replaces this dialog too.
  const [accountOpen, setAccountOpen] = useState(false);

  const adding = mode === 'add';
  const rows = summarizeProfiles(profiles, activeId);
  // summarizeProfiles already sorts the active profile first, so this partition
  // needs no second sort.
  const mainRow = adding ? null : rows.find((r) => r.isActive) ?? null;
  const otherRows = adding ? rows : rows.filter((r) => !r.isActive);

  // The one way out, whichever path got here. 'add' mode owes its caller a
  // profile, and it owes it *after* the import rather than before, so the roster
  // is seated with the merged list instead of the empty one it was created with.
  const finishWith = (profile) => {
    if (adding) onPick(profile);
    onClose();
  };

  const handleCreate = () => {
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    // ensureProfile in 'add' mode: creating a guest must not make them you.
    // A name that folds onto a profile you already have comes back as that
    // profile — the near-miss this picker exists to catch.
    const { profile } = adding ? ensureProfile(trimmed) : createProfile(trimmed);
    setNameInput('');
    setCreating(false);
    finishWith(profile);
  };

  const handleDelete = (row) => {
    ask({
      title: `Delete ${row.name}?`,
      message: row.characters > 0
        ? `Their ${row.shows} show${row.shows === 1 ? '' : 's'} and ${row.characters} characters will be deleted from this device. You can add the list again later.`
        : null,
      confirmLabel: `Delete ${row.name}`,
      cancelLabel: 'Keep',
      onConfirm: () => removeProfile(row.id),
    });
  };

  const handleRow = (row) => {
    if (adding) onPick(profiles[row.id]);
    else selectProfile(row.id);
    onClose();
  };

  const renderRow = (row) => {
    // Already seated players stay visible but inert. Hiding them would leave
    // you hunting for a name that is right there on the roster behind the modal.
    // Only the disabled button dims, never the row: the "In game" badge beside
    // it is the reason the row is inert, and dimmed with it (the whole row at
    // 40%) it fell to 2.34:1 — a disabled control is exempt from contrast, the
    // label explaining it is not.
    const seated = adding && excludeIds.includes(row.id);

    return (
      <div
        key={row.id}
        className={`flex items-center gap-3 rounded-pop border-2 p-3 transition-colors
          ${row.isActive && !adding
            ? 'border-pop-purple bg-pop-purple/15'
            : 'border-line-strong bg-surface'}`}
      >
        {!adding && (
          <button
            type="button"
            onClick={() => setFaceFor(profiles[row.id])}
            aria-label={`Choose ${row.name}'s character`}
            title="Choose character"
            className="focus-pop group relative h-12 w-12 flex-shrink-0"
          >
            {/* The frame clips the picture; the badge sits outside it, on the
                corner, so a bare face does not read as a plain avatar. */}
            <span className="absolute inset-0 isolate overflow-hidden rounded-pop border border-ink bg-surface-2">
              <Portrait portrait={portraitFor(profiles[row.id])} name={row.name} initialClass="text-xl" />
            </span>
            <span
              aria-hidden="true"
              className="absolute -right-1.5 -bottom-1.5 grid h-5 w-5 place-items-center border border-paper bg-ink
                text-[0.6875rem] text-paper group-hover:bg-pop-pink"
            >
              <Icon name="pencil" />
            </span>
          </button>
        )}
        <button
          onClick={() => handleRow(row)}
          disabled={seated}
          aria-pressed={adding ? undefined : row.isActive}
          // Named explicitly: the ▸ is decorative and the counts below are the
          // kind of detail that makes a screen-reader label worse rather than
          // better.
          aria-label={adding
            ? `Add ${row.name} to this game`
            : `Make ${row.name} your main profile`}
          className="focus-pop min-w-0 flex-1 rounded-pop-sm text-left disabled:opacity-40"
        >
          <span className="block truncate font-display font-extrabold text-fg-strong">
            <span aria-hidden="true">{row.isActive && !adding ? '▸ ' : ''}</span>{row.name}
          </span>
          <span className="mt-0.5 block text-sm text-fg-subtle">
            {row.shows} show{row.shows === 1 ? '' : 's'}, {row.characters} characters
          </span>
        </button>

        {seated && <Badge tone="neutral">In game</Badge>}
        {row.characters === 0 && !seated && <Badge tone="amber">Empty</Badge>}

        {!adding && (
          <>
            {/* A bare glyph like delete's rather than a block like edit's: the
                row already holds a face and two controls, and on a phone a
                third block squeezed the name to a couple of letters. */}
            {onOpenRecord && (
              <button
                type="button"
                onClick={() => onOpenRecord(row.id)}
                aria-label={`${row.name}'s record`}
                title="Play record"
                className="focus-pop grid h-11 w-11 flex-shrink-0 place-items-center rounded-pop-sm text-fg-icon
                  hover:text-fg-strong"
              >
                <Icon name="trophy" />
              </button>
            )}
            <Button
              variant="neutral"
              size="sm"
              aria-label={`Edit ${row.name}'s profile`}
              title="Edit name and list"
              onClick={() => onEditList(row.id)}
            >
              <Icon name="pencil" />
            </Button>
            <button
              onClick={() => handleDelete(row)}
              aria-label={`Delete ${row.name}`}
              className="focus-pop grid h-11 w-11 flex-shrink-0 place-items-center rounded-pop-sm text-fg-icon hover:text-pop-red"
            >
              <Icon name="trash" />
            </button>
          </>
        )}
      </div>
    );
  };

  if (accountOpen) return <AccountModal onClose={() => setAccountOpen(false)} />;

  if (faceFor) {
    return (
      <PortraitPicker
        profile={faceFor}
        onClose={() => setFaceFor(null)}
        onSave={saveProfile}
      />
    );
  }

  // Replaces this dialog rather than stacking on top of it: two <Modal>s means
  // two fixed backdrops and two Escape handlers over what reads as one panel.
  if (importing) {
    return (
      <ListImport
        profile={importing === 'new' ? null : importing}
        // Closing comes back here: nothing was created, so there is still a
        // choice to make.
        onClose={() => setImporting(null)}
        // Saved through the store, not useProfile: ListImport only hands the
        // merged profile back, and a bare write would leave the hub's profile
        // pill stale and swallow the quota banner ProfileProvider raises. Then
        // made the main profile — saveProfile has already put it in the map
        // selectProfile reads — unless this is a guest for the couch.
        onImported={(merged) => {
          saveProfile(merged);
          // An existing profile's list: back to the profiles, now with it.
          if (importing !== 'new') { setImporting(null); return; }
          if (!adding) selectProfile(merged.id);
          finishWith(merged);
        }}
      />
    );
  }

  return (
    <>
      <Modal onClose={onClose} width="sm">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-display text-2xl font-extrabold text-fg-strong">
            {adding ? 'Add a player' : invite ? `Join room ${invite.code}` : 'Your profiles'}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="focus-pop -mr-2 grid h-11 w-11 place-items-center rounded-pop-sm text-xl font-black text-fg-icon hover:text-fg-strong"
          >
            ✕
          </button>
        </div>

        {/* The one sentence that explains the whole model. Without it, "main" and
            "also saved" read as an arbitrary sort order. */}
        <p className="mb-6 text-sm text-fg-helper">
          {adding
            ? 'Pick someone saved on this device, or add someone new.'
            : invite
              ? `Add your anime list${invite.title ? ` to play ${invite.title}` : ''}, or join with just a name.`
              : 'Your main profile is who you are online. Use the others to play on this device.'}
        </p>

        {rows.length === 0 && !creating && (
          <p className="mb-5 text-center text-fg-subtle">
            No profiles yet. Add your list once and every game uses it.
          </p>
        )}

        {mainRow && (
          <div className="mb-5">
            <p className="mb-2 font-display text-xs font-bold text-fg-subtle">
              Main profile
            </p>
            {renderRow(mainRow)}
            {mainRow.shows === 0 && (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                className="mt-3"
                onClick={() => setImporting(profiles[mainRow.id])}
              >
                Add my list
              </Button>
            )}
          </div>
        )}

        {otherRows.length > 0 && (
          <div className="mb-5">
            {!adding && (
              <p className="mb-2 font-display text-xs font-bold text-fg-subtle">
                Also saved on this device
              </p>
            )}
            <div className="space-y-3">{otherRows.map(renderRow)}</div>
          </div>
        )}

        {creating ? (
          <div>
            <Label htmlFor="new-profile-name">New profile name</Label>
            <Input
              id="new-profile-name"
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && nameInput.trim() && handleCreate()}
              placeholder={adding ? 'Player name...' : 'Enter your name...'}
              autoFocus
              className="mb-3 text-lg"
            />
            <div className="flex gap-3">
              <Button variant="neutral" onClick={() => { setCreating(false); setNameInput(''); }}>
                Cancel
              </Button>
              <Button
                variant="success"
                className="flex-1"
                onClick={handleCreate}
                disabled={!nameInput.trim()}
              >
                {adding ? 'Add' : 'Create'}
              </Button>
            </div>
          </div>
        ) : (
          <div>
            {/* Primary only when it is the one thing to do here. */}
            <Button variant={rows.length === 0 ? 'primary' : 'neutral'} fullWidth onClick={() => setImporting('new')}>
              {adding ? 'New player from their list' : rows.length === 0 ? 'Add my list' : 'New profile from a list'}
            </Button>
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="focus-pop mt-2 min-h-6 w-full rounded-pop-sm text-sm text-fg-subtle hover:text-fg-strong"
            >
              Just a name, no list
            </button>
          </div>
        )}
        {/* The menu's picker only. A room's (RoomSetup) is about to use the uid
            that signing in can change. */}
        {onOpenRecord && <AccountRow onOpen={() => setAccountOpen(true)} className="mt-6 text-center" />}
      </Modal>
      {dialog}
    </>
  );
}
