import { useCallback, useEffect, useId, useState } from 'react';
import StandingsList from '../shared/components/StandingsList';
import { useConfirm } from '../shared/hooks/useConfirm';
import { useFriends } from '../shared/hooks/useFriends';
import {
  addToGroup, cancelGroupInvite, leaveGroup, readGroupGames, removeFromGroup, renameGroup,
} from '../shared/services/groups';
import { GROUP_MAX, GROUP_NAME_MAX, cleanGroupName, groupSignature, groupStandings, nextMaker } from '../shared/utils/groups';
import { monthRange } from '../shared/utils/months';
import { Banner, Button, GhostButton, Input, Label, Modal } from '../shared/ui';
import MonthStepper from './MonthStepper';
import PeriodToggle from './PeriodToggle';

// One group: its board, and the people in it. The board is read once for each
// view, a month at a time, and the whole list only when All time is pressed.

// When games began to be saved: no board has anything before it.
const FIRST_MONTH = monthRange(new Date(2026, 11, 26).getTime()).from;

export default function GroupBoard({ group, friends, myName, onClose }) {
  const { uid } = useFriends();
  const [thisMonth] = useState(() => monthRange(Date.now()).from);
  const [month, setMonth] = useState(thisMonth);
  const [allTime, setAllTime] = useState(false);
  // Keyed by view AND by who is in it: somebody joining can bring older games.
  const view = `${allTime ? 'all' : month}:${groupSignature(group)}`;
  const [read, setRead] = useState({}); // { [view]: games or 'error' }
  const games = read[view];
  const [error, setError] = useState('');
  const { ask, dialog } = useConfirm();
  const headingId = useId();
  const range = allTime ? null : monthRange(month);

  useEffect(() => {
    if (games) return undefined;
    let live = true;
    const done = (value) => { if (live) setRead((r) => ({ ...r, [view]: value })); };
    readGroupGames(group, allTime ? null : monthRange(month)).then(done).catch(() => done('error'));
    return () => { live = false; };
  }, [group, allTime, month, view, games]);

  const run = useCallback(async (action) => {
    setError('');
    try {
      await action();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  }, []);

  const rows = Array.isArray(games) ? groupStandings(group, games, range ?? {}) : [];
  const isMaker = group.maker === uid;
  const inIt = new Set([...group.members, ...group.invited].map((m) => m.uid));
  const addable = inIt.size < GROUP_MAX ? friends.filter((f) => !inIt.has(f.uid)) : [];
  const heir = group.members.find((m) => m.uid === nextMaker(group, uid));

  const remove = (m) => ask({
    title: `Remove ${m.name}?`,
    message: `Games you’ve already played still count for everyone else, but ${m.name} comes off the board.`,
    confirmLabel: `Remove ${m.name}`,
    cancelLabel: 'Keep',
    onConfirm: () => run(() => removeFromGroup(group, m.uid)),
  });
  const leave = () => ask({
    title: `Leave ${group.name}?`,
    message: !heir ? 'You’re the last one in it, so the group and its scores are deleted.'
      : `You come off the board.${isMaker ? ` ${heir.name} looks after the group from now on.` : ''}`,
    confirmLabel: 'Leave group',
    cancelLabel: 'Stay',
    onConfirm: async () => { if (await run(() => leaveGroup(group))) onClose(); },
  });

  return (
    <>
      <Modal onClose={onClose} width="md" labelledBy={headingId}>
        <h2 id={headingId} className="mb-4 font-display text-2xl font-bold text-fg-strong [overflow-wrap:anywhere]">{group.name}</h2>
        <div className="flex flex-col gap-5">
          <PeriodToggle allTime={allTime} onChange={setAllTime} />
          {!allTime && <MonthStepper month={month} earliest={FIRST_MONTH} latest={thisMonth} onChange={setMonth} />}
          {!games && <p className="text-fg-body">Adding up your games…</p>}
          {games === 'error' && <Banner tone="danger">Couldn’t load the scores. Check your connection and try again.</Banner>}
          {Array.isArray(games) && (rows.length > 0 ? <StandingsList rows={rows} me={uid} /> : (
            <p className="text-fg-body">
              {allTime ? 'No games yet.' : 'No games this month.'} An online game counts when everyone in the group plays in it.
            </p>
          ))}
          <p className="text-sm text-fg-helper">
            You get a point for each player you finish above, in online games everyone in the group played.
          </p>

          <div>
            <h3 className="font-display text-xl font-bold text-fg-strong">People</h3>
            <ul>
              {group.members.map((m) => (
                <Person key={m.uid} name={m.name} note={m.uid === group.maker ? 'Looks after the group' : null} you={m.uid === uid}>
                  {isMaker && m.uid !== uid && (
                    <GhostButton className="shrink-0 text-sm" aria-label={`Remove ${m.name}`} onClick={() => remove(m)}>Remove</GhostButton>
                  )}
                </Person>
              ))}
              {group.invited.map((m) => (
                <Person key={m.uid} name={m.name} note="Hasn’t answered yet">
                  {(isMaker || m.by === uid) && (
                    <GhostButton
                      className="shrink-0 text-sm"
                      aria-label={`Take back ${m.name}’s invite`}
                      onClick={() => run(() => cancelGroupInvite(group.id, m.uid))}
                    >
                      Take back
                    </GhostButton>
                  )}
                </Person>
              ))}
              {addable.map((f) => (
                <Person key={f.uid} name={f.name} note="Your friend">
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Add ${f.name} to the group`}
                    onClick={() => run(() => addToGroup(group, f, myName))}
                    disabled={!myName}
                  >
                    Add
                  </Button>
                </Person>
              ))}
            </ul>
          </div>

          <Rename group={group} onRename={(name) => run(() => renameGroup(group, name))} />
          {error && <Banner tone="danger">{error}</Banner>}
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" onClick={onClose}>Close</Button>
            <GhostButton className="ml-auto" onClick={leave}>Leave group</GhostButton>
          </div>
        </div>
      </Modal>
      {dialog}
    </>
  );
}

function Person({ name, note, you = false, children }) {
  return (
    <li className="flex items-center gap-3 border-b border-line py-2 last:border-0">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display font-bold leading-tight text-fg-strong">{name}{you && ' (you)'}</span>
        {note && <span className="block truncate text-sm text-fg-helper">{note}</span>}
      </span>
      {children}
    </li>
  );
}

function Rename({ group, onRename }) {
  const [name, setName] = useState(group.name);
  const [busy, setBusy] = useState(false);
  const id = useId();
  const next = cleanGroupName(name);
  const submit = async (e) => {
    e.preventDefault();
    if (busy || !next || next === group.name) return;
    setBusy(true);
    await onRename(next);
    setBusy(false);
  };
  return (
    <form onSubmit={submit}>
      <Label htmlFor={id}>Group name</Label>
      <div className="flex gap-3">
        <Input
          id={id}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={GROUP_NAME_MAX}
          autoComplete="off"
          className="flex-1"
        />
        <Button type="submit" variant="secondary" disabled={busy || !next || next === group.name}>Rename</Button>
      </div>
    </form>
  );
}
