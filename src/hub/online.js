import { accountHub } from '../shared/services/accountHub';
import { friendsState, keepFriends, subscribeFriends } from '../shared/services/friends';
import { storage } from '../shared/services/storage';
import { ACCOUNT_KEY } from '../shared/utils/accountSave';

// What the menu does for friends and for a signed-in player, loaded once it is up
// so none of it is in the startup bundle. On a device with no friends, groups,
// requests or friend code it reads one saved flag and stops, and the same for one
// nobody signed in on. `onFriends` hears every change. Returns the stop.
export function startOnline(onFriends) {
  const stop = subscribeFriends(() => onFriends(friendsState()));
  keepFriends();
  accountHub.menu = () => {
    if (storage.getItem(ACCOUNT_KEY)) import('../shared/services/account').then((m) => m.keepAccount()).catch(() => {});
  };
  if (accountHub.calm) accountHub.menu();
  return () => {
    stop();
    accountHub.menu = null;
  };
}
