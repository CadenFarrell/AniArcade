import { Icon } from '../shared/ui';

// The Friends page (FriendsScreen.jsx), from the hub's top bar beside the trophy.
// Shown on any build with a database (services/onlineAvailable.js), profile or
// not: friends belong to the DEVICE, not to a profile. Unlike the trophy it
// wears its word at every width, small under the icon on a phone, because it is
// the menu's only way to a friend's room code. The playtest bots refuse it by
// name (playtest/core/generic.js): the page has no game on it, and its buttons
// write to the database the build points at.
// `requests` is how many people have asked to be friends, or asked you into a
// group: the only sign of one
// on the menu.
export default function FriendsButton({ onClick, requests = 0 }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-tour="friends"
      aria-label={requests ? `Friends, ${requests} ${requests === 1 ? 'request' : 'requests'}` : undefined}
      className="focus-pop group flex h-10 min-w-10 flex-col items-center justify-center rounded-pop-sm px-1 text-fg-icon
        transition-colors hover:bg-wash hover:text-fg-strong sm:flex-row sm:gap-1.5 sm:px-2"
    >
      <Icon name="crew" className="text-xl" />
      <span className="font-display text-[0.625rem] font-bold leading-none text-fg-subtle group-hover:text-fg-strong sm:text-sm">
        Friends{requests > 0 && <span className="text-pop-pink"> ({requests})</span>}
      </span>
    </button>
  );
}
