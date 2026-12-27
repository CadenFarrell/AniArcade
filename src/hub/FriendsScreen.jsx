import { useState } from 'react';
import AccountModal from '../shared/components/AccountModal';
import AccountRow from '../shared/components/AccountRow';
import { Screen } from '../shared/ui';
import FriendsList from './FriendsList';
import GroupsCard from './GroupsCard';
import JoinRoomCard from './JoinRoomCard';

// The Friends page: friends (FriendsList.jsx), then groups and their boards
// (GroupsCard.jsx), then a room code (JoinRoomCard.jsx). A full hub view and its
// own chunk (hub/onDemand.js), since most visits never open it.
export default function FriendsScreen({ profileName = '', friendCode = null, games = [], onRoom, onBack, backLabel = '← Hub' }) {
  const [accountOpen, setAccountOpen] = useState(false);
  return (
    <Screen width="md" onBack={onBack} backLabel={backLabel}>
      <h1 className="mb-5 font-display text-4xl font-bold leading-none text-fg-strong">Friends</h1>
      <div className="flex flex-col gap-5">
        <FriendsList myName={profileName} games={games} invited={friendCode} onRoom={onRoom} />
        <GroupsCard myName={profileName} />
        <JoinRoomCard gameIds={games.map((g) => g.id)} onFound={onRoom} />
        <AccountRow onOpen={() => setAccountOpen(true)} />
      </div>
      {accountOpen && <AccountModal onClose={() => setAccountOpen(false)} />}
    </Screen>
  );
}
