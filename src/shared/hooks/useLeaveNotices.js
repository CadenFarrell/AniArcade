import { useEffect, useRef, useState } from 'react';
import { isPresent } from '../utils/presence';

export const NOTICE_MS = 5000;

// "Ben left the room" and "Ben is back", each up for a few seconds.
//
// Worked out from the statuses every device already has, so nothing is written.
// A player's FIRST status is only remembered, never announced: that is what
// keeps a refresh from replaying everyone who left before it, and a new player
// joining from reading as a return. A dropped connection says nothing until its
// grace runs out, because the countdown banner is already saying it.
export function useLeaveNotices(players, statuses, myId) {
  const [notices, setNotices] = useState([]);
  const seen = useRef(new Map());
  const count = useRef(0);

  useEffect(() => {
    const fresh = [];
    for (const p of players ?? []) {
      const status = statuses?.[p.id];
      if (!status || p.id === myId) continue;
      const here = isPresent(status);
      const before = seen.current.get(p.id);
      seen.current.set(p.id, here);
      if (before === undefined || before === here) continue;
      count.current += 1;
      fresh.push({ key: count.current, id: p.id, name: p.name, left: !here, until: Date.now() + NOTICE_MS });
    }
    if (!fresh.length) return;
    // A newer notice about someone replaces the older one.
    // A departure is news from the room rather than state derived from props, and
    // the ref above lets each one through once, so this cannot cascade.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNotices((old) => [...old.filter((n) => !fresh.some((f) => f.id === n.id)), ...fresh]);
  }, [players, statuses, myId]);

  useEffect(() => {
    if (!notices.length) return undefined;
    const next = Math.min(...notices.map((n) => n.until));
    const timer = setTimeout(
      () => setNotices((old) => old.filter((n) => n.until > next)),
      Math.max(0, next - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [notices]);

  return notices;
}
