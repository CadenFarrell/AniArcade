import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import { useConfirm } from '../hooks/useConfirm';
import { useOnline } from '../hooks/useOnline';
import {
  accountState, deleteAccount, prepareSignIn, retryAccount, signIn, signOutHere, subscribeAccount,
} from '../services/account';
import { Banner, Button, Modal } from '../ui';

// Sign in with Google, and once in, what is saved and the ways out. Opened from
// the profile picker, the Friends page and the first-visit welcome, never inside
// a room: signing in can make this device somebody else (services/account.js).

const SAVED = {
  saved: 'Everything here is saved to your account.',
  saving: 'Saving…',
  waiting: 'You played on another device too. That gets added when you go back to the menu.',
  offline: 'Not everything is saved yet. It’ll save when you’re back online.',
  full: 'This browser’s storage is full, so your save can’t load. Delete a profile you don’t use, then try again.',
};

// `reload` is a prop so a test can see it asked for.
export default function AccountModal({ onClose, reload = () => window.location.reload() }) {
  const { account, phase } = useSyncExternalStore(subscribeAccount, accountState);
  const online = useOnline();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [replacing, setReplacing] = useState(null);
  const { ask, dialog } = useConfirm();
  const titleId = useId();
  const signedIn = account && phase !== 'signed-out';

  // Now, not on the press: account.js's prepareSignIn says why.
  useEffect(() => {
    let gone = false;
    if (!online) return undefined;
    prepareSignIn().then(
      () => { if (!gone) { setReady(true); setError(''); } },
      (e) => { if (!gone) setError(e.message); },
    );
    return () => { gone = true; };
  }, [online]);

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      return await action();
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      setBusy(false);
    }
  };
  const settle = (result) => {
    setReplacing(result?.replaces ? result : null);
    if (result?.done && result.reload) reload();
  };

  const leave = async (options) => {
    const left = await run(() => signOutHere(options));
    if (left) reload();
    else if (left === false) {
      ask({
        title: 'Sign out without saving?',
        message: 'Your latest games haven’t reached your account. If you sign out now, they’re gone.',
        confirmLabel: 'Sign out anyway',
        cancelLabel: 'Stay signed in',
        onConfirm: () => leave({ anyway: true }),
      });
    }
  };
  const askLeave = () => ask({
    title: 'Sign out?',
    message: 'Every profile and list comes off this device. They’re kept in your account for when you sign in again.',
    confirmLabel: 'Sign out',
    onConfirm: () => leave(),
  });
  const askDelete = () => ask({
    title: 'Delete your account?',
    message: 'Your online save, friends, groups and online scores are deleted for good. What’s on this device stays. Google will ask you to sign in once more.',
    confirmLabel: 'Delete my account',
    cancelLabel: 'Keep it',
    onConfirm: async () => { if (await run(() => deleteAccount())) reload(); },
  });

  let body;
  if (replacing) {
    body = (
      <>
        <h2 id={titleId} className="mb-2 font-display text-2xl font-extrabold text-fg-strong">You already have a save</h2>
        <p className="mb-6 text-fg-body">
          Your account has its own profiles, games and friends. They’ll replace what’s on this device, and what’s
          here now will be gone.
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" disabled={busy} onClick={() => run(replacing.go).then(settle)}>
            {busy ? 'Loading your save…' : 'Use my account'}
          </Button>
        </div>
      </>
    );
  } else if (signedIn) {
    body = (
      <>
        <h2 id={titleId} className="mb-2 font-display text-2xl font-extrabold text-fg-strong">Your account</h2>
        <p className="mb-1 font-bold text-fg-strong [overflow-wrap:anywhere]">{account.email || 'Signed in with Google'}</p>
        <p role="status" className="mb-6 text-fg-body">
          {account.restoring && phase !== 'saving' ? 'Your save hasn’t finished loading.' : SAVED[phase]}
        </p>
        {(account.restoring || phase === 'offline' || phase === 'full') && (
          <Button
            variant="primary" fullWidth className="mb-3" disabled={busy || !online}
            onClick={() => run(retryAccount).then(settle)}
          >
            Try again
          </Button>
        )}
        <Button variant="secondary" fullWidth disabled={busy} onClick={askLeave}>Sign out</Button>
        <button
          type="button"
          disabled={busy || !ready}
          onClick={askDelete}
          className="focus-pop mt-4 min-h-6 w-full rounded-pop-sm text-sm text-fg-subtle hover:text-fg-strong disabled:text-fg-disabled"
        >
          Delete my account
        </button>
        <button
          type="button"
          onClick={onClose}
          className="focus-pop mt-3 min-h-6 w-full rounded-pop-sm text-sm text-fg-subtle hover:text-fg-strong"
        >
          Close
        </button>
      </>
    );
  } else {
    body = (
      <>
        <h2 id={titleId} className="mb-2 font-display text-2xl font-extrabold text-fg-strong">
          {account ? 'Sign in again' : 'Save your progress'}
        </h2>
        <p className="mb-6 text-fg-body">
          {account
            ? 'This browser signed you out, so new games aren’t being saved to your account.'
            : 'Sign in to keep your profiles, wins and friends if you change phones or clear your browser. You can always play without it.'}
        </p>
        <Button
          variant="primary" size="lg" fullWidth disabled={busy || !ready || !online}
          onClick={() => run(() => signIn()).then(settle)}
        >
          {busy ? 'Signing in…' : 'Sign in with Google'}
        </Button>
        {!online && <p className="mt-3 text-sm text-fg-helper">You’re offline. Connect to sign in.</p>}
        <button
          type="button"
          onClick={onClose}
          className="focus-pop mt-5 min-h-6 w-full rounded-pop-sm text-sm text-fg-subtle hover:text-fg-strong"
        >
          Not now
        </button>
      </>
    );
  }

  return (
    <>
      <Modal onClose={busy ? () => {} : onClose} width="sm" labelledBy={titleId}>
        {body}
        {error && <Banner tone="danger" className="mt-4">{error}</Banner>}
      </Modal>
      {dialog}
    </>
  );
}
