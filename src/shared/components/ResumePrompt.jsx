import { arrive } from '../services/moments';
import { Button, Icon, Modal } from '../ui';

/**
 * "Resume Game?", over the setup screen of a game left unfinished on this device
 * (useSavedGame's `offer`). The bots answer it by these words (playtest/core/generic.js).
 *
 * It names the table, because the device may have changed hands since: whose game
 * it was is what tells you whether to pick it up. `detail` is anything the game
 * has to add, such as where it had got to.
 *
 * Escape discards; a stray backdrop click does not, or it would throw a game away.
 * The browser's back button leaves the setup screen underneath, and the save stays.
 * `waiting` holds the button while something the round needs is still loading.
 */
export default function ResumePrompt({ players = [], detail = null, waiting = false, onResume, onDiscard }) {
  return (
    <Modal onClose={onDiscard} closeOnBackdrop={false} backThrough className="text-center">
      <div className="mb-4 text-6xl text-fg-strong"><Icon name="play" /></div>
      <h2 className="mb-3 font-display text-3xl font-extrabold text-fg-strong">Resume Game?</h2>
      <p className="mb-2 text-lg text-fg-body">You have an unfinished game. Pick up where you left off?</p>
      {players.length > 0 && (
        <p className="font-bold text-fg-strong [overflow-wrap:anywhere]">{players.map((p) => p.name).join(', ')}</p>
      )}
      {detail && <p className="mt-2 text-fg-body">{detail}</p>}
      <div className="mt-8 flex flex-col gap-3">
        <Button variant="success" size="lg" fullWidth disabled={waiting} onClick={() => { arrive(); onResume(); }}>
          {waiting ? 'Loading…' : 'Resume Game'}
        </Button>
        <Button variant="neutral" size="lg" fullWidth onClick={onDiscard}>
          Start Fresh
        </Button>
      </div>
    </Modal>
  );
}
