import { Button } from '../../../shared/ui';

// Online, the character card stays until everyone who can see it has read it
// (useRoom's revealWaiting), so this is a Ready for the host as well.
export default function RevealReady({ ready, waiting, onReady }) {
  return (
    <>
      <Button variant="primary" size="xl" fullWidth disabled={ready} onClick={onReady}>
        {ready ? 'Ready ✓' : 'Ready'}
      </Button>
      {ready && waiting.length > 0 && (
        <p role="status" className="mt-2 text-center text-sm text-fg-helper">
          Waiting for {waiting.length <= 2 ? waiting.join(' and ') : `${waiting.length} players`}.
        </p>
      )}
    </>
  );
}
