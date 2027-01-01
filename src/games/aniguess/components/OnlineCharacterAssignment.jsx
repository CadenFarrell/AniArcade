import { useState } from 'react';
import { getAssignableAnimeList, pickRandomCharacter } from '../utils/characterPool';
import { readRecentDeals } from '../../../shared/utils/recentDeals';
import AnimeBrowser from './AnimeBrowser';
import { usePopularCast } from '../hooks/usePopularCast';
import PickBoard from '../../../shared/components/PickBoard';
import { Avatar, Button, Icon, Screen, Wordmark } from '../../../shared/ui';

const NO_SHARED_HELP = 'The host can turn off “Shared shows only” in the lobby.';
const NO_POPULAR_HELP = 'Couldn’t load the characters. Check your connection and try again.';

// Online assignment. Unlike the local pass-and-play CharacterAssignment (one
// device passed around), every non-assignee device shows this same screen. Each
// player can put ONE pick up and approve one, all of them stay on screen
// (shared/utils/pickBoard.js), and OnlineGame locks one in once everybody
// approves it. Putting a pick up approves it, except when one player picks alone
// (a table of two): that would lock the first roll with no chance to look at it,
// so there the button is a plain "Use this character".
export default function OnlineCharacterAssignment({
  guesser, allPlayers, sharedShowsOnly = true, showsOff = [], twoStepRandom = false,
  // The round's settings when it deals "Any popular show", else null — see
  // CharacterAssignment. Each device here loads its own sample; the proposal
  // carries the character itself, so the samples never have to agree.
  popular = null,
  // `players` is everyone seated, for the names: a leaver's pick stays up.
  players = allPlayers, pickBoard = [], voterCount, myPlayerId, onPropose, onApprove, assignmentNumber, totalPlayers, earlier = [],
}) {
  const [browseMode, setBrowseMode] = useState(false);

  const { cast, shows, openShow } = usePopularCast(Boolean(popular), popular ?? {});
  const loading = Boolean(popular) && cast === undefined;
  const filteredAnimeList = popular ? cast ?? [] : getAssignableAnimeList(guesser, allPlayers, sharedShowsOnly, showsOff);
  const mine = pickBoard.some((p) => p.by === myPlayerId);

  const proposeRandom = () => {
    const character = pickRandomCharacter(filteredAnimeList, twoStepRandom, earlier, readRecentDeals('aniguess'));
    if (character) onPropose(character);
    setBrowseMode(false);
  };
  const proposePick = (character) => { onPropose(character); setBrowseMode(false); };

  return (
    <Screen center width="md">
      <p className="mb-6 text-center text-base text-fg-subtle">
        Character {assignmentNumber} of {totalPlayers}
      </p>
      <p className="mb-4 text-center font-display text-3xl font-extrabold text-fg-strong">
        Pick a character for
      </p>
      <Wordmark tone="pink" size="md" level={2} className="mb-3">
        {guesser.name}
      </Wordmark>
      <p className="mb-8 text-center text-fg-helper">
        {voterCount > 1 ? 'Pick together. Everyone has to approve.' : 'It’s your choice. Look before you lock it in.'}
      </p>

      {loading ? (
        <p className="text-center text-base text-fg-subtle">Loading characters…</p>
      ) : filteredAnimeList.length === 0 ? (
        <div className="text-center">
          <div className="mb-5 text-6xl text-pop-amber"><Icon name="warning" /></div>
          <p className="text-lg text-fg-body">
            {popular ? NO_POPULAR_HELP : <>{guesser.name} shares no shows with the other players.{' '}{NO_SHARED_HELP}</>}
          </p>
        </div>
      ) : browseMode ? (
        <AnimeBrowser
          animeList={popular ? shows : filteredAnimeList}
          onOpenShow={popular ? openShow : null}
          guesserName={guesser.name}
          sharedShowsOnly={!popular && sharedShowsOnly}
          actionLabel="Propose"
          onSelect={proposePick}
          onBack={() => setBrowseMode(false)}
          emptyMessage={popular ? NO_POPULAR_HELP : NO_SHARED_HELP}
        />
      ) : (
        <>
          {pickBoard.length === 0 && (
            <p className="mb-6 text-center text-fg-subtle">
              No picks yet.
            </p>
          )}
          <PickBoard
            picks={pickBoard}
            players={players}
            voterCount={voterCount}
            myPlayerId={myPlayerId}
            onApprove={onApprove}
            labelOf={(c) => c.name}
            soloLabel="Use this character"
            render={(c) => (
              <div className="flex items-center gap-4">
                <Avatar src={c.imageUrl} size="md" />
                <div className="min-w-0">
                  <p className="font-display text-2xl font-extrabold text-fg-strong [overflow-wrap:anywhere]">{c.name}</p>
                  <p className="text-fg-body">from {c.series}</p>
                </div>
              </div>
            )}
          />
          {!mine && pickBoard.length > 0 && (
            <p className="mb-3 text-center text-sm text-fg-subtle">Or add your own. It won&apos;t replace anyone&apos;s.</p>
          )}
          <div className="flex gap-4">
            <Button variant="info" size="lg" className="flex-1" onClick={proposeRandom}>
              {mine ? 'Re-roll mine' : 'Pick at random'}
            </Button>
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setBrowseMode(true)}>
              {mine ? 'Change mine' : 'Choose a character'}
            </Button>
          </div>
          {mine && voterCount > 1 && (
            <p className="mt-3 text-center text-sm text-fg-subtle">
              Changing your pick clears everyone else&apos;s approval of it.
            </p>
          )}
        </>
      )}
    </Screen>
  );
}
