import { useState } from 'react';
import { onlineAvailable } from '../services/onlineAvailable';
import { storage } from '../services/storage';

/**
 * The one line that leads to AccountModal. Reads the saved key and nothing else,
 * so a picker opened a hundred times never loads Firebase. Draws nothing in a
 * build with no database. The email is a press away, in the dialog, never here: this
 * sits on screens other people are looking at (Caden, 2027-01-01).
 */
export default function AccountRow({ onOpen, className = '' }) {
  const [account] = useState(() => storage.getItem('aniarcade_account'));
  if (!onlineAvailable) return null;
  return (
    <p className={`text-sm text-fg-helper ${className}`}>
      {account ? 'Saved to your Google account. ' : 'Changing phones? Keep your progress. '}
      <button
        type="button"
        onClick={onOpen}
        className="focus-pop min-h-6 rounded-md font-bold text-fg-body underline decoration-2 underline-offset-2 hover:text-fg-strong"
      >
        {account ? 'Your account' : 'Sign in with Google'}
      </button>
    </p>
  );
}
