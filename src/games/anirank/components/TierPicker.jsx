import { useState } from 'react';
import { AXES } from '../axes';
import { nameIdeas } from '../listNames';
import { FORMAT_NAMES, MAX_LIST_NAME_LEN } from '../tiers';
import {
  Badge,
  Banner,
  Button,
  Card,
  CardRow,
  Field,
  GhostButton,
  Icon,
  Modal,
  Screen,
  Wordmark,
} from '../../../shared/ui';
import Combobox from '../../../shared/ui/Combobox';

// Every tier list saved on this device, grouped by whose it is.
//
// Lists are shown for EVERY axis, not just the one picked at setup. Someone
// looking for "All-time" is looking for it by name, and hiding it because the
// setup screen currently says "Underrated → Overrated" would read as data loss.
// The mode a list was built for is a badge on its row instead.
//
// Building a list for another seated player is picking their name here. That is
// the whole pass-the-device story, and it needs no screen of its own.

const AXIS_LABEL = Object.fromEntries(AXES.map((a) => [a.id, a.label]));

export default function TierPicker({
  players, listsFor, prompts = [], axis, defaultFormat = 'tiers', poolCounts,
  saveError, onOpen, onCreate, onDelete, onDuplicate, onCompare, onBack,
}) {
  const [creatingFor, setCreatingFor] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const labelOf = (list) =>
    AXIS_LABEL[list.axisId] ?? prompts.find((p) => p.id === list.axisId)?.text ?? 'Custom';

  const total = players.reduce((n, p) => n + listsFor(p.id).length, 0);

  return (
    <>
      <Screen width="md" onBack={onBack} backLabel="← Setup">
        <Wordmark tone="amber" subtitle={defaultFormat === 'duel' ? 'Pick between two, and keep the order' : 'Your whole list, sorted once and kept'} className="mb-8">
          {defaultFormat === 'duel' ? 'Your lists' : 'Tier lists'}
        </Wordmark>

        {saveError && <Banner tone="danger" className="mb-4">{saveError}</Banner>}

        {/* A guided ranking draws on each player's own list, not this shared count. */}
        {defaultFormat !== 'duel' && (
          <p className="mb-6 text-center text-base text-fg-helper">
            {poolCounts.shows} shows · {poolCounts.characters} characters to draw from
            {players.length > 1 && ' (shared by everyone seated)'}
          </p>
        )}

        {players.map((player) => {
          const lists = listsFor(player.id);
          return (
            <Card key={player.id} title={player.name} padding="lg" className="mb-4">
              {lists.length === 0 && (
                <p className="mb-3 text-base text-fg-subtle">No lists yet.</p>
              )}

              {lists.map((list) => (
                <CardRow key={list.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(player.id, list.id)}
                    className="focus-pop min-w-0 flex-1 rounded-pop-sm py-1 text-left hover:bg-wash-soft"
                  >
                    <span className="block truncate font-display text-lg font-extrabold text-fg-strong">
                      {list.name || 'Untitled list'}
                    </span>
                    <span className="block truncate text-sm text-fg-helper">
                      {labelOf(list)} · {list.items === 'characters' ? 'Characters' : 'Shows'}
                    </span>
                  </button>
                  <Badge tone="neutral">{FORMAT_NAMES[list.format]}</Badge>
                  <Button
                    variant="neutral"
                    size="sm"
                    aria-label={`Duplicate ${list.name}`}
                    onClick={() => onDuplicate(player.id, list.id)}
                  >
                    ⧉
                  </Button>
                  <button
                    onClick={() => setConfirmDelete({ profileId: player.id, list })}
                    aria-label={`Delete ${list.name}`}
                    className="focus-pop grid h-11 w-11 flex-shrink-0 place-items-center rounded-pop-sm
                      text-lg font-black text-pop-red hover:text-fg-strong"
                  >
                    <Icon name="cross" />
                  </button>
                </CardRow>
              ))}

              <div className="pt-3">
                <Button
                  variant="secondary"
                  size="md"
                  fullWidth
                  onClick={() => setCreatingFor(player)}
                >
                  ＋ New list for {player.name}
                </Button>
              </div>
            </Card>
          );
        })}

        {/* Two lists is the minimum for a comparison to exist, and they do not
            have to belong to different people — "me in 2023 vs me now" is the
            same question. */}
        <Button
          variant="primary"
          size="xl"
          fullWidth
          className="mt-4"
          disabled={total < 2}
          onClick={onCompare}
        >
          Compare two lists
        </Button>
        {total < 2 && (
          <p className="mt-3 text-center text-sm text-fg-subtle">
            Save two lists to compare them.
          </p>
        )}
      </Screen>

      {creatingFor && (
        <NewListModal
          player={creatingFor}
          axis={axis}
          defaultFormat={defaultFormat}
          taken={listsFor(creatingFor.id).map((l) => l.name)}
          onCreate={(draft) => { onCreate(creatingFor.id, draft); setCreatingFor(null); }}
          onClose={() => setCreatingFor(null)}
        />
      )}

      {/* A tier list is an hour of sorting. It does not get a bare ✕. */}
      {confirmDelete && (
        <Modal onClose={() => setConfirmDelete(null)} width="sm">
          <h2 className="mb-3 font-display text-2xl font-black text-fg-strong">
            Delete “{confirmDelete.list.name || 'Untitled list'}”?
          </h2>
          <p className="mb-6 text-base text-fg-body">This cannot be undone.</p>
          <div className="flex gap-3">
            <Button
              variant="danger"
              size="lg"
              fullWidth
              onClick={() => {
                onDelete(confirmDelete.profileId, confirmDelete.list.id);
                setConfirmDelete(null);
              }}
            >
              Delete
            </Button>
            <Button variant="neutral" size="lg" fullWidth onClick={() => setConfirmDelete(null)}>
              Keep
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}

function NewListModal({ player, axis, defaultFormat, taken, onCreate, onClose }) {
  const [name, setName] = useState('');
  const duel = defaultFormat === 'duel';
  const noun = axis.items === 'characters' ? 'characters' : 'shows';
  const ideas = nameIdeas({ axis, format: defaultFormat, taken, typed: name, year: new Date().getFullYear() });
  const create = () => onCreate({ name: name.trim() || (duel ? `Favourite ${noun}` : ''), format: defaultFormat });

  return (
    <Modal onClose={onClose} width="sm">
      <h2 className="mb-4 font-display text-2xl font-black text-fg-strong">
        New list for {player.name}
      </h2>

      <Field label="Name" htmlFor="tier-list-name" className="mb-4">
        <Combobox
          id="tier-list-name"
          value={name}
          onChange={setName}
          suggestions={ideas}
          onSelect={setName}
          onSubmit={create}
          optionKey={(idea) => idea}
          renderOption={(idea) => <span className="truncate text-base text-fg-strong">{idea}</span>}
          ariaLabel="Name"
          maxLength={MAX_LIST_NAME_LEN}
          placeholder={duel ? `Favourite ${noun}` : 'All-time'}
          autoFocus
        />
      </Field>

      {/* The mode is fixed at creation because it decides which pool the list
          draws from — shows or characters — and switching it later would empty
          the list. Tiers or Ranking is the board's own toggle. */}
      <p className="mb-6 text-sm text-fg-helper">
        {duel ? (
          <>You sort your {noun} into piles, then pick between two at a time. You can stop and come back.</>
        ) : (
          <>
            Ranking <strong className="text-fg-strong">{axis.label}</strong> over your {noun}. Change
            the mode in setup.
          </>
        )}
      </p>

      <div className="flex gap-3">
        <Button
          variant="primary"
          size="lg"
          fullWidth
          onClick={create}
        >
          Create
        </Button>
        <GhostButton onClick={onClose}>Cancel</GhostButton>
      </div>
    </Modal>
  );
}
