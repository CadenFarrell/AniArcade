import { useEffect, useId, useState } from 'react';
import { createCrew, joinCrew, readCrews } from '../services/crew';
import { CREW_NAME_MAX, defaultCrewName } from '../utils/crew';
import { Banner, Button, Card, GhostButton, Input, Label } from '../ui';
import { CrewPitch } from './CrewBoard';

// Getting a whole room into a crew without anyone typing a code (settled with
// Caden 2026-12-26): anyone at the table offers one of their crews, or a new
// one, and every other device gets Join and Not now. In every lobby (under
// PlayerRoster) and under final results (RoomShell), never mid-round.
//
// JOINING IS ALWAYS THIS DEVICE'S OWN PRESS, the invite link's rule too: from
// then on it posts every game it finishes. The card says so before the button.

// Invites this device said "Not now" to, by room and crew, so the lobby's
// answer is not asked again under the results. Memory only: another evening's
// invite is a fresh question.
const declined = new Set();

export default function CrewInvite({ room }) {
  const { invite = null, inviteCrew, markCrewJoined } = room.handoff?.crew ?? {};
  const me = room.myPlayerId;
  const roster = room.players ?? room.gameSession?.players ?? [];
  const here = roster.filter((p) => ['active', 'dropping'].includes(room.playerStatuses?.[p.id] ?? 'active'));

  const [crews, setCrews] = useState(readCrews);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [, redraw] = useState(0);

  const code = invite?.code ?? null;
  const member = code != null && crews.some((c) => c.code === code);
  // Already in this crew, from another night: the table is told so by itself.
  const unmarked = member && !invite.joined.includes(me);
  useEffect(() => {
    if (unmarked) markCrewJoined?.(code);
  }, [unmarked, markCrewJoined, code]);

  if (!inviteCrew || (!invite && here.length < 2)) return null;

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e?.message || 'Something went wrong. Try again.');
    }
    setCrews(readCrews());
    setBusy(false);
  };
  const offer = (makeCrew) => run(async () => {
    await inviteCrew(await makeCrew());
    setChoosing(false);
  });
  const problem = error && <Banner tone="danger" className="mt-3">{error}</Banner>;

  if (choosing) {
    return (
      <CrewChooser
        crews={crews}
        myName={roster.find((p) => p.id === me)?.name}
        busy={busy}
        onPick={(crew) => offer(async () => crew)}
        onCreate={(name) => offer(() => createCrew(name))}
        onCancel={() => { setChoosing(false); setError(''); }}
      >
        {problem}
      </CrewChooser>
    );
  }

  if (!invite) {
    return (
      <Button variant="secondary" fullWidth className="mb-6" onClick={() => setChoosing(true)}>
        Invite everyone to a crew
      </Button>
    );
  }

  if (member) {
    const inCrew = here.filter((p) => p.id === me || invite.joined.includes(p.id)).length;
    return (
      <Card title={`Crew: ${invite.name}`} padding="sm" className="mb-6">
        <p role="status" className="text-fg-body">
          {inCrew === here.length ? 'Everyone here is in.' : `${inCrew} of ${here.length} here are in.`}{' '}
          Games you finish from now on count.
        </p>
        <GhostButton className="mt-1 text-sm" onClick={() => setChoosing(true)}>Choose another crew</GhostButton>
      </Card>
    );
  }

  const key = `${room.roomCode}:${code}`;
  const join = () => run(() => joinCrew(code));
  if (declined.has(key)) {
    return (
      <div className="mb-6">
        <Button variant="secondary" fullWidth onClick={join} disabled={busy}>
          {busy ? 'Joining…' : `Join ${invite.name}`}
        </Button>
        {problem}
      </div>
    );
  }
  return (
    <Card title={`${invite.byName || 'Someone here'} invited you to ${invite.name}`} padding="lg" className="mb-6">
      <CrewPitch className="text-fg-body" />
      <p className="mt-3 mb-4 text-sm text-fg-helper">
        If you join, this device sends the crew every game it finishes from now on, until you leave
        from the crew board on the menu.
      </p>
      <div className="flex gap-3">
        <Button variant="success" fullWidth onClick={join} disabled={busy}>{busy ? 'Joining…' : 'Join'}</Button>
        <Button
          variant="secondary"
          fullWidth
          onClick={() => { declined.add(key); redraw((n) => n + 1); }}
          disabled={busy}
        >
          Not now
        </Button>
      </div>
      {problem}
    </Card>
  );
}

// Which crew to offer: one this device is in, or a new one named here.
function CrewChooser({ crews, myName, busy, onPick, onCreate, onCancel, children }) {
  const [name, setName] = useState('');
  const nameId = useId();
  return (
    <Card title="Invite everyone to a crew" padding="lg" className="mb-6">
      <CrewPitch className="mb-4 text-fg-body" />
      {crews.length > 0 && (
        <div className="mb-5 flex flex-col gap-2">
          {crews.map((c) => (
            <Button key={c.code} variant="secondary" fullWidth onClick={() => onPick(c)} disabled={busy}>
              Invite to {c.name}
            </Button>
          ))}
        </div>
      )}
      <Label htmlFor={nameId}>{crews.length ? 'Or start a new crew' : 'Name your crew'}</Label>
      <Input
        id={nameId}
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value.slice(0, CREW_NAME_MAX))}
        placeholder={defaultCrewName(myName)}
        maxLength={CREW_NAME_MAX}
        autoComplete="off"
      />
      <Button
        variant="success"
        fullWidth
        className="mt-3"
        onClick={() => onCreate(name || defaultCrewName(myName))}
        disabled={busy}
      >
        {busy ? 'Inviting…' : 'Start a crew and invite'}
      </Button>
      {children}
      <GhostButton className="mt-3" onClick={onCancel} disabled={busy}>Cancel</GhostButton>
    </Card>
  );
}
