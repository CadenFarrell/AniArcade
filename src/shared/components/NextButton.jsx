import { useContext, useEffect, useRef } from 'react';
import { CeremonyContext } from '../context/ceremonyContext';
import { Button } from '../ui';

// How long Enter does nothing after the screen arrives. The Enter that locked
// an answer lands on the reveal it caused, in the very same keydown when the
// game is local, and a second impatient one is right behind it.
const GUARD_MS = 600;

// These answer Enter themselves, or are where somebody is typing.
const OWN_ENTER = 'input, textarea, select, button, a, [contenteditable], [role="slider"]';

// The button that leaves a round's reveal, which Enter also presses from
// anywhere on the page. Only between rounds (Caden, 2026-12-27): on a setup
// screen or a handoff a stray Enter would start a game or show a secret, and
// "Play again" on final scores is a decision, so those stay plain Buttons.
//
// `enterKey` names the screen when one button stays up across several
// (AniDraft turning its roles over), so each gets the guard afresh. A staged
// reveal holds Enter until its splash has landed: AniFake's would otherwise be
// left before the fake was shown. Online this goes through HostNext.
export default function NextButton({ enterKey = null, ...button }) {
  const ref = useRef(null);
  const holdMs = (useContext(CeremonyContext)?.splashAt ?? 0) + GUARD_MS;

  useEffect(() => {
    const from = performance.now() + holdMs;
    const onKey = (e) => {
      if (e.key !== 'Enter' || e.repeat || e.defaultPrevented) return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (performance.now() < from || e.target?.closest?.(OWN_ENTER)) return;
      // Inert is the page behind an open dialog or the pause screen.
      if (!ref.current || ref.current.closest('[inert]')) return;
      e.preventDefault();
      ref.current.click();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enterKey, holdMs]);

  return <Button ref={ref} {...button} />;
}
