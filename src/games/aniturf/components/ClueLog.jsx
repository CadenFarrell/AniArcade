import PlayerFace from '../../../shared/components/PlayerFace';
import { Badge, Card, Mark } from '../../../shared/ui';
import { TEAM_STYLE } from '../../../shared/components/teams/teamStyle';
import { other } from '../rules';

// Every clue so far, newest first, each with what its guesses turned up: the
// table's memory of which word was meant for which characters — worth having when
// a later clue says "Ninja: 2" again and a guesser wonders whether one of those
// was already found.
export default function ClueLog({ game, players, limit = null }) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (cell) => game.board[cell]?.name ?? '?';
  const turns = [];
  for (const entry of game.log) {
    if (entry.kind === 'clue') turns.push({ clue: entry, events: [] });
    else if (turns.length && entry.kind !== 'migrate') turns.at(-1).events.push(entry);
  }
  const shown = turns.reverse().slice(0, limit ?? turns.length);
  if (!shown.length) return null;
  return (
    <Card title="Clues" padding="sm" className="mb-6">
      <ol>
        {shown.map(({ clue, events }, idx) => {
          const giver = byId.get(clue.by);
          return (
            <li key={`${turns.length - idx}`} className="border-b border-line px-1 py-2.5 last:border-0">
              <div className="flex items-center gap-2">
                {giver && <PlayerFace player={giver} />}
                <Badge tone={TEAM_STYLE[clue.team].tone}>{TEAM_STYLE[clue.team].name}</Badge>
                <span className="min-w-0 flex-1 truncate font-display text-lg font-bold text-fg-strong">
                  {clue.word} · {clue.number}
                </span>
                {giver && <span className="shrink-0 text-sm text-fg-helper">{giver.name}</span>}
              </div>
              {events.length > 0 && (
                <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 pl-1 text-sm text-fg-body">
                  {events.map((e, j) => (
                    <li key={j} className="flex items-center gap-1">
                      {e.kind === 'claim' && <><Mark yes label="found" /> {name(e.cell)}{e.rival ? ' (rival)' : ''}</>}
                      {e.kind === 'miss' && <><Mark yes={false} label="nobody’s" /> {name(e.cell)}</>}
                      {e.kind === 'other' && (
                        <><Mark yes={false} label="wrong" /> {name(e.cell)} ({TEAM_STYLE[other(e.team)].name}’s)</>
                      )}
                      {e.kind === 'stop' && <span className="text-fg-helper">Stopped</span>}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
