import { useState } from 'react';
import RoundHeader from '../../../shared/components/RoundHeader';
import { StartBar } from '../../../shared/components/SetupLayout';
import { Button } from '../../../shared/ui';
import { teamSlots } from '../rules';
import { themeOf } from '../themes';
import BuildParts from './BuildParts';

// One voter's ballot in "Best build": every OTHER player's whole build, and one
// vote. Select, then "Cast vote", like the role-by-role Ballot. Each option is
// named "<name>’s build" (what the bots press) and described by its parts.
export default function BuildBallot({ game, players, voter, onCast, title = 'Your Vote' }) {
  const [choice, setChoice] = useState(null);
  const { question } = themeOf(game.theme);
  const nameOf = (id) => players.find((p) => p.id === id)?.name ?? 'Someone';
  return (
    <>
      <RoundHeader
        title={title}
        tag={`Round ${game.round + 1}/${game.rounds}`}
        hint={`${question} Vote for one build. Yours isn’t listed.`}
      />
      <div role="radiogroup" aria-label={question} className="grid gap-3 sm:grid-cols-2">
        {game.order.filter((id) => id !== voter).map((id) => {
          const on = choice === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${nameOf(id)}’s build`}
              aria-describedby={`anidraft-build-${id}`}
              onClick={() => setChoice(id)}
              className={`btn-pop focus-pop flex w-full flex-col items-stretch justify-start rounded-none! p-0! text-left
                ${on ? 'border-ink bg-ink text-paper' : 'border-ink bg-surface text-fg-strong'}`}
            >
              <span className="block p-3">
                <span className="mb-1 flex items-center justify-between gap-2 font-display text-lg font-bold">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{nameOf(id)}’s build</span>
                  {on && (
                    <span aria-hidden="true" className="shrink-0 border border-ink bg-pop-magenta px-1.5 py-0.5 text-xs text-paper">Vote</span>
                  )}
                </span>
                <BuildParts id={`anidraft-build-${id}`} roles={game.roles} slots={teamSlots(game, id)} inverse={on} />
              </span>
            </button>
          );
        })}
      </div>
      <StartBar width="split" status={choice ? `Your vote: ${nameOf(choice)}’s build.` : 'Tap the best build.'} ready={Boolean(choice)}>
        <Button variant="primary" size="lg" disabled={!choice} onClick={() => onCast([choice])}>Cast vote</Button>
      </StartBar>
    </>
  );
}
