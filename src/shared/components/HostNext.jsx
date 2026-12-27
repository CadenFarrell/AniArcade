import { useRoomTurn } from '../context/roomTurnContext';
import { readyCount, readyLine } from '../utils/ready';
import NextButton from './NextButton';

// The button that moves a game on from a reveal, for local play and a room
// alike. Locally it is a plain NextButton (Enter presses it, a guest's Ready too). In a room only the HOST gets it, with a
// line saying who has finished reading; everyone else gets "Ready".
//
// It was anyone's to press, and guests started rounds other people were still
// reading (Caden's playtest, 2026-12-26). The host is told, never held: Next
// always works, so a player who wandered off cannot stop the table.
//
// `readyKey` names the screen, and must differ from every other screen of the
// same game that has one of these (utils/ready.js): the round, the turn.
// `children` is the host's label; the bots find it by those words.
export default function HostNext({ readyKey, onClick, children, className = '', fullWidth = false, ...button }) {
  const turn = useRoomTurn();
  if (!turn) {
    return (
      <NextButton enterKey={readyKey} fullWidth={fullWidth} className={className} onClick={onClick} {...button}>
        {children}
      </NextButton>
    );
  }

  const key = String(readyKey);
  const iAmReady = turn.ready?.[turn.myId] === key;
  const line = turn.isHost
    ? readyLine(readyCount({ ...turn, key }))
    : `Waiting for ${turn.hostName || 'the host'} to continue.`;
  return (
    <div className={`flex flex-col gap-1 ${fullWidth ? 'w-full' : 'items-end'} ${className}`}>
      {turn.isHost ? (
        <NextButton enterKey={key} fullWidth={fullWidth} onClick={onClick} {...button}>{children}</NextButton>
      ) : (
        <NextButton enterKey={key} fullWidth={fullWidth} {...button} disabled={iAmReady} onClick={() => turn.markReady?.(key)}>
          {iAmReady ? 'Ready ✓' : 'Ready'}
        </NextButton>
      )}
      {line && (
        <p role="status" className={`text-sm leading-snug text-fg-helper ${fullWidth ? 'text-center' : 'max-w-xs text-right'}`}>
          {line}
        </p>
      )}
    </div>
  );
}
