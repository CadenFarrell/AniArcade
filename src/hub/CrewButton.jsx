import { Icon } from '../shared/ui';

// The crew board (CrewScreen.jsx), from the hub's top bar beside the trophy:
// RecordButton's quiet glyph, for RecordButton's reason. Shown on any build
// with a database (services/crewsAvailable.js), profile or not: a
// crew belongs to the DEVICE, not to a profile. Its name is what the playtest
// bots refuse (playtest/core/generic.js), since the board is a page with no
// game on it and its buttons write to the database the build points at.
export default function CrewButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Crew board"
      title="Crew board"
      className="focus-pop grid h-10 w-10 place-items-center rounded-pop-sm text-xl text-fg-icon
        transition-colors hover:bg-wash hover:text-fg-strong"
    >
      <Icon name="crew" />
    </button>
  );
}
