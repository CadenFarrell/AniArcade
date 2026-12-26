import { Button } from '../../../shared/ui';

// The table overruling the app on a typed reason (rules.acceptReason), for the
// round's reveal and the board's. A solid button under a question, the full
// width on a phone: as small text beside the reason, players never saw it
// (playtest, 2026-12-26). `what` finishes its name: "Accept Kai’s reason".
export default function AcceptReason({ accepted, what, onClick }) {
  return (
    <div className="mt-1 mb-1 flex basis-full flex-wrap items-center gap-x-3 gap-y-1">
      <span className="text-sm text-fg-helper">
        {accepted ? 'The table accepted this.' : 'Marked wrong. Close enough?'}
      </span>
      <Button
        variant={accepted ? 'secondary' : 'success'}
        size="sm"
        className="w-full sm:ml-auto sm:w-auto"
        aria-label={`${accepted ? 'Undo accepting' : 'Accept'} ${what}`}
        onClick={onClick}
      >
        {accepted ? 'Undo' : 'Accept'}
      </Button>
    </div>
  );
}
