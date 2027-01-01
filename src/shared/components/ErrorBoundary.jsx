import { Component, useState } from 'react';
import { reportCrash } from '../services/crashReport';
import { storage } from '../services/storage';
import { keysToClear } from '../utils/resetKeys';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import Screen from '../ui/Screen';
import { Icon, Kana } from '../ui';
import { KANA } from '../ui/kanaText';

// Kachi stands behind a line over it, drawn here rather than through Kachi.jsx (and sized
// inline, without its stylesheet) so the boundary leans on nothing else. A dropped connection is the likeliest reason to be here at all,
// and it can take the picture too, so the stamp is what shows when that fails.
function ErrorMark({ face, icon, tone }) {
  const [failed, setFailed] = useState(false);
  if (!failed) {
    return (
      <div className="mb-5 overflow-hidden border-b border-line-strong" style={{ height: '8.5rem' }}>
        <img
          src={`/kachi/rest-${face}-2.webp`}
          alt=""
          width="814"
          height="640"
          onError={() => setFailed(true)}
          className="mx-auto"
          // Taller than its box: the line hides where the drawing stops. Shifted because
          // she stands right of the picture's middle, which leaves room for her arm.
          style={{ height: '10.5rem', width: 'auto', maxWidth: 'none', transform: 'translateX(-7%)' }}
        />
      </div>
    );
  }
  return (
    <div
      className={`mx-auto mb-5 grid size-16 place-items-center rounded-pop-sm border border-ink text-4xl text-paper
        shadow-pop-sm ${tone}`}
    >
      <Icon name={icon} />
    </div>
  );
}

// Both screens are one panel of the page — WaitingScreen's ink-ruled frame,
// with Kachi or, without her, the mark stamped in an ink block — so a
// crash looks like part of the arcade rather than the bare column it was before
// the restyle. The stamp's ink is the meaning: amber (warning) for a download
// that failed, crimson (wrong) for a real crash. She never speaks here: no
// jokes when something broke. Still no texture utility and no Backdrop: the
// boundary must render with as little as possible, since whatever crashed may
// be something the rest of the page is built from.
//
// `dialog` (a boundary around a dialog that loads on demand, HubScreen's
// OnDemandDialog) draws the same panel in a Modal over the page instead, since
// a Screen there would land under the hub's board; `onClose` is its Escape.
function ErrorPanel({ face, icon, tone, title, dialog = false, onClose, children }) {
  const body = (
    <>
      <ErrorMark face={face} icon={icon} tone={tone} />
      <h2 className="mb-3 font-display text-3xl font-bold text-fg-strong">
        {title} <Kana className="ml-1 text-base text-fg-subtle">{KANA.error}</Kana>
      </h2>
      {children}
    </>
  );
  if (dialog) return <Modal onClose={onClose} className="text-center">{body}</Modal>;
  return (
    <Screen center width="md" className="text-center">
      <div className="rounded-pop border border-ink bg-surface px-6 py-8 shadow-pop">{body}</div>
    </Screen>
  );
}

// The one deliberate exception to "no class components" — React requires
// a class component for componentDidCatch/getDerivedStateFromError.
//
// Mounted twice, and the two do different jobs. The root one (main.jsx) is the
// last resort: nothing is left to return to, so it only offers the reset. The
// per-game one (HubScreen) wraps a single <Game>, so it can offer the menu
// instead — one game's render crash used to blank the whole arcade with no way
// back, which turned any bug in the newest game into a bug in all of them.
export default class ErrorBoundary extends Component {
  state = { hasError: false, loadFailed: false };

  // `gameLoad` is lazyGame's tag for a game whose code never downloaded — a
  // dropped connection, or a tab left open across a deploy, whose old chunk
  // filenames no longer exist. That is not a crash, and the screen must not
  // treat it as one: a reload fixes it, and Reset would throw away saved rooms,
  // tier lists and settings for nothing.
  static getDerivedStateFromError(error) {
    return { hasError: true, loadFailed: Boolean(error?.gameLoad) };
  }

  // Logged here and reported home (services/crashReport.js), which does
  // nothing for a failed download, offline, or on a dev server. `gameId` is
  // HubScreen's, on the per-game mount; the root one has none to give.
  componentDidCatch(error, info) {
    console.error('AniArcade crashed:', error, info);
    reportCrash(error, { componentStack: info?.componentStack, gameId: this.props.gameId });
  }

  // Clears everything except the player's imported profiles — see
  // resetKeys.js for why the list is inverted rather than enumerating the
  // game keys, which is what left this clearing one stale name for three games.
  handleReset = () => {
    for (const key of keysToClear(storage.keys())) storage.removeItem(key);
    window.location.reload();
  };

  // `subject` is what the boundary wraps, in the screens' own words: "this
  // game" unless told otherwise (the hub's record page, which loads on demand
  // like a game, passes "your record").
  render() {
    const { subject = 'this game', dialog = false } = this.props;
    // Over the hub, a dialog's way out closes it; a view's leads to the menu.
    const backText = dialog ? 'Close' : 'Back to the hub';
    if (this.state.loadFailed) {
      const { onBack } = this.props;
      return (
        <ErrorPanel face="worry" icon="warning" tone="bg-pop-amber" title={`Couldn't load ${subject}`} dialog={dialog} onClose={onBack}>
          <p className="text-fg-body text-lg mb-8">
            Check your connection and reload. If the site was just updated, that loads the new version.
          </p>
          <Button variant="primary" size="xl" fullWidth onClick={() => window.location.reload()} className="mb-4">
            Reload
          </Button>
          {onBack && (
            <Button variant="neutral" size="lg" fullWidth onClick={onBack}>
              {backText}
            </Button>
          )}
        </ErrorPanel>
      );
    }

    if (this.state.hasError) {
      const { onBack } = this.props;
      return (
        // No <Backdrop /> here: the boundary catches render crashes, so it has
        // to stay as close to plain markup as possible.
        <ErrorPanel face="surprise" icon="burst" tone="bg-pop-red" title="Something went wrong" dialog={dialog} onClose={onBack}>
          <p className="text-fg-body text-lg mb-8">
            {onBack
              ? `${subject[0].toUpperCase()}${subject.slice(1)} stopped working. Go back to the menu and try again. If it keeps happening, reset.`
              : 'AniArcade hit an unexpected error. Resetting your in-progress game usually fixes it.'}
          </p>
          {/* Leaving is offered first and styled as the primary action: it is
              the one that costs nothing. Reset discards every saved room, tier
              list and setting on the device, so it should not be the button
              someone hits on the way past. Profiles survive either way. */}
          {onBack && (
            <Button variant="primary" size="xl" fullWidth onClick={onBack} className="mb-4">
              {backText}
            </Button>
          )}
          <Button
            variant={onBack ? 'danger' : 'primary'}
            size="lg"
            fullWidth
            onClick={this.handleReset}
          >
            Reset Game &amp; Reload
          </Button>
          {onBack && (
            <p className="mt-4 text-sm text-fg-subtle">
              Reset clears saved rooms, tier lists and settings. Your profiles and anime lists are kept.
            </p>
          )}
        </ErrorPanel>
      );
    }
    return this.props.children;
  }
}
