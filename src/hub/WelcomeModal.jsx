import { useState } from 'react';
import AccountModal from '../shared/components/AccountModal';
import ListImport from '../shared/components/ListImport';
import { useProfileStore } from '../shared/context/profileContext';
import { onlineAvailable } from '../shared/services/onlineAvailable';
import { Button, Modal } from '../shared/ui';
import { markWelcomeSeen } from './welcomeSeen';

// The first thing a brand-new player meets after PRESS START, and only while
// this device has no profiles at all: the arcade is built from your anime list,
// so the list is the first step, and the setup used to be a hint pointing at
// the top bar, a picker, a name box and then the import. Here it is one press
// to the import, which names the profile after the account. A player with an
// account signs in instead, and gets their profiles back.
export default function WelcomeModal({ onClose }) {
  const { saveProfile, selectProfile } = useProfileStore();
  const [importing, setImporting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const close = () => {
    markWelcomeSeen();
    onClose();
  };

  // Replaces this dialog rather than stacking on it, as ProfilePicker does.
  if (importing) {
    return (
      <ListImport
        profile={null}
        onClose={() => setImporting(false)}
        onImported={(merged) => {
          saveProfile(merged);
          selectProfile(merged.id);
          close();
        }}
      />
    );
  }

  if (signingIn) return <AccountModal onClose={() => setSigningIn(false)} />;

  return (
    <Modal onClose={close} width="sm">
      <h2 className="mb-2 font-display text-2xl font-extrabold text-fg-strong">Welcome to AniArcade</h2>
      <p className="mb-6 text-fg-body">
        The games use characters from shows you&rsquo;ve watched. Add your list from AniList, MyAnimeList
        or Kitsu once, and it works in every game.
      </p>
      <Button variant="primary" size="lg" fullWidth onClick={() => setImporting(true)}>
        Add my list
      </Button>
      {onlineAvailable && (
        <Button variant="secondary" fullWidth className="mt-3" onClick={() => setSigningIn(true)}>
          Sign in with Google
        </Button>
      )}
      <button
        type="button"
        onClick={close}
        className="focus-pop mt-5 min-h-6 w-full rounded-pop-sm text-sm text-fg-subtle hover:text-fg-strong"
      >
        Not now
      </button>
    </Modal>
  );
}
