import PlayerRow from '../../../shared/components/PlayerRow';
import { TEAM_STYLE } from '../../../shared/components/teams/teamStyle';
import { TEAMS } from '../../../shared/utils/teams';

/**
 * Both teams mid-game: a strip each in the team's ink and texture, with its
 * points and "Playing now", over its members' faces. `compact` drops the faces,
 * so what is under them fits a phone without scrolling. Never colour alone: each strip is named.
 */
export default function TeamScores({ game, players, youId = null, departedIds = [], compact = false }) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const live = game.phase === 'choosing' || game.phase === 'acting';
  return (
    <div className={`mb-4 grid gap-3 ${compact ? 'grid-cols-2' : 'sm:grid-cols-2'}`}>
      {TEAMS.map((team) => {
        const s = TEAM_STYLE[team];
        const total = game.teamScores[team];
        const members = game.teams[team].map((id) => byId.get(id)).filter(Boolean);
        return (
          <section key={team} aria-label={`${s.name} team`} className="overflow-hidden rounded-pop border border-ink bg-surface">
            <header className={`relative flex flex-wrap items-center gap-1 px-3 py-1.5 text-paper ${compact ? 'h-full' : ''} ${s.fill}`}>
              <span aria-hidden="true" className={`absolute inset-0 ${s.texture}`} />
              {/* On a solid patch of the team's ink: text over the texture's
                  paper lines is not something axe can measure. */}
              <span className={`relative flex items-baseline gap-2 px-1.5 ${s.fill}`}>
                <span className="font-display text-lg font-bold">{s.name}</span>
                <span className="text-xs font-bold">{total} pt{total === 1 ? '' : 's'}</span>
              </span>
              {live && game.team === team && (
                <span className="relative ml-auto rounded-md border border-ink bg-surface px-1.5 font-display text-[0.625rem] font-bold text-fg-strong">
                  Playing now
                </span>
              )}
            </header>
            {!compact && (
              <PlayerRow
                players={members}
                label={`${s.name} team`}
                activeId={live ? game.actor : null}
                youId={youId}
                dimIds={departedIds}
                status={(p) => {
                  if (departedIds.includes(p.id)) return <Tag>left</Tag>;
                  return live && p.id === game.actor ? <Tag>acting</Tag> : null;
                }}
                className="mb-0! pb-2"
              />
            )}
          </section>
        );
      })}
    </div>
  );
}

function Tag({ children }) {
  return <span className="font-display text-[0.625rem] font-bold text-fg-helper">{children}</span>;
}
