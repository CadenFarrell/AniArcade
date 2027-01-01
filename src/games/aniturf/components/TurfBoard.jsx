import { useState } from 'react';
import { Icon } from '../../../shared/ui';
import { TEAM_STYLE } from '../../../shared/components/teams/teamStyle';
import { TEAMS, ownerOf, rivalsFound, rivalsLeft } from '../rules';

// The 5×5 board. Every screen of the game draws it. With `onSelect` the open
// characters are buttons named "Pick <name>"; without it, all are pictures.
//
// `keyView` ({ red, blue, rival }) overlays the key: whose each character is, ringed in
// that team's ink with its letter, a rival in amber with a burst, and nobody's
// dimmed. A rival somebody has found keeps its burst for the whole table to see. It is passed ONLY where
// the key may be seen — on a clue-giver's own screen (locally, between a
// handoff and "Give the clue") and on the results, when it is a secret no more.
// `keyTeam` is the clue-giver's team, whose ring is the thicker of the two.
//
// A found character takes its team's ink AND texture AND letter, one who was
// nobody's is greyed with a ✗, and each square's accessible name says all of
// it, so nothing on the board is colour alone.
export default function TurfBoard({
  game, onSelect = null, selected = null, keyView = null, keyTeam = null, className = '',
}) {
  const { board, marks } = game;
  const taken = rivalsFound(game);
  const left = rivalsLeft(game);
  return (
    // max-w-md: at max-w-xl the board ran ~710px tall and past the bottom of an
    // 800px laptop window. A phone is narrower than either, so it is unchanged.
    <div className={`mx-auto mb-5 w-full max-w-md ${className}`}>
      <ol aria-label="Board" className="grid grid-cols-5 gap-1 sm:gap-1.5">
        {board.map((ch, i) => (
          <li key={ch.id ?? i} className="min-w-0">
            <Cell
              ch={ch}
              mark={marks[i]}
              onPress={onSelect && marks[i] == null ? () => onSelect(i) : null}
              selected={selected === i}
              keyed={Boolean(keyView)}
              owner={ownerOf(keyView, i)}
              rival={taken.includes(i)}
              keyTeam={keyTeam}
            />
          </li>
        ))}
      </ol>
      {/* What the marks on a key mean, wherever a key is shown. */}
      {keyView && (
        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-fg-helper">
          {TEAMS.map((team) => (
            <span key={team} className="flex items-center gap-1">
              <Letter team={team} className="h-4 w-4 text-[0.5625rem]" />
              {TEAM_STYLE[team].name}’s{team === keyTeam ? ' (your team)' : ''}
            </span>
          ))}
          {keyView.rival.length > 0 && (
            <span className="flex items-center gap-1">
              <RivalMark className="h-4 w-4 text-[0.5625rem]" />
              Rival, for whoever finds it first
            </span>
          )}
          <span>Dimmed: nobody’s</span>
        </p>
      )}
      {!keyView && left > 0 && (
        <p className="mt-2 text-center text-xs text-fg-helper">
          {left === 1 ? '1 rival is' : `${left} rivals are`} still hidden. {left === 1 ? 'It counts' : 'They count'} for whichever team finds {left === 1 ? 'it' : 'them'} first.
        </p>
      )}
    </div>
  );
}

function Letter({ team, className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`grid place-items-center rounded-md border border-ink font-display font-bold leading-none text-paper
        ${TEAM_STYLE[team].fill} ${className}`}
    >
      {TEAM_STYLE[team].letter}
    </span>
  );
}

function RivalMark({ className = '' }) {
  return (
    <span aria-hidden="true" className={`grid place-items-center rounded-md border border-ink bg-pop-amber text-paper ${className}`}>
      <Icon name="burst" />
    </span>
  );
}

function describe(ch, mark, keyed, owner, rival) {
  if (mark === 'miss') return `${ch.name}, guessed, nobody’s`;
  if (mark) return `${ch.name}, ${rival ? 'rival, found by' : 'found,'} ${TEAM_STYLE[mark].name}${rival ? '' : '’s'}`;
  if (!keyed) return ch.name;
  if (owner === 'rival') return `${ch.name}, rival`;
  return `${ch.name}, ${owner ? `${TEAM_STYLE[owner].name}’s` : 'nobody’s'}`;
}

function Cell({ ch, mark, onPress, selected, keyed, owner, rival, keyTeam }) {
  const found = mark && mark !== 'miss' ? TEAM_STYLE[mark] : null;
  const missed = mark === 'miss';
  // A mark that changed while this square was on screen lands — a team's ink
  // floods in and its letter stamps down. Only a CHANGE: the board remounts on
  // every screen of a turn, and replaying every mark each time would turn the
  // board into noise. Compared during render, the arcade's pattern for state
  // that follows a prop.
  const [seenMark, setSeenMark] = useState(mark);
  const [landed, setLanded] = useState(false);
  if (seenMark !== mark) {
    setSeenMark(mark);
    setLanded(mark != null);
  }
  const open = mark == null;
  const frame = `relative flex w-full flex-col overflow-hidden border-2 border-ink bg-surface text-left
    ${selected ? 'ring-3 ring-focus ring-offset-2 ring-offset-canvas' : ''}
    ${onPress ? 'btn-pop focus-pop shadow-pop-sm' : ''}`;

  const body = (
    <>
      <span className="relative isolate block aspect-square w-full overflow-hidden border-b border-ink bg-surface-2">
        <CardArt
          ch={ch}
          // Pictures dim, never text: an opacity over the name would take it
          // under 4.5:1.
          dim={missed || (keyed && open && !owner)}
          grey={!open}
        />
        {found && (
          <>
            <span aria-hidden="true" className={`absolute inset-0 ${found.fill} opacity-75 mix-blend-multiply ${landed ? 'curtain-in' : ''}`} />
            <span aria-hidden="true" className={`absolute inset-0 ${found.texture}`} />
            <span
              aria-hidden="true"
              style={landed ? { animationDelay: '260ms' } : undefined}
              className={`absolute top-1 left-1 ${landed ? 'stamp-in' : ''}`}
            >
              <Letter team={mark} className="h-6 w-6 text-sm" />
            </span>
            {rival && <RivalMark className="absolute right-1 bottom-1 h-5 w-5 text-xs" />}
          </>
        )}
        {missed && (
          <span aria-hidden="true" className={`plus-grid absolute inset-0 grid place-items-center bg-surface-2/70 ${landed ? 'curtain-in' : ''}`}>
            <span
              style={landed ? { animationDelay: '300ms' } : undefined}
              className={`grid h-8 w-8 place-items-center rounded-pop-sm border border-ink bg-ink text-lg text-paper sm:h-10 sm:w-10 sm:text-2xl
                ${landed ? 'stamp-in' : ''}`}
            >
              <Icon name="cross" />
            </span>
          </span>
        )}
        {open && owner === 'rival' && (
          <>
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 ring-6 ring-inset ring-pop-amber" />
            <RivalMark className="absolute right-1 bottom-1 h-5 w-5 text-xs" />
          </>
        )}
        {open && owner && owner !== 'rival' && (
          <>
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 ring-inset ${TEAM_STYLE[owner].ring}
                ${owner === keyTeam ? 'ring-6' : 'ring-3'}`}
            />
            <Letter team={owner} className="absolute right-1 bottom-1 h-5 w-5 text-xs" />
          </>
        )}
      </span>
      <span
        className={`min-h-[2.4em] px-1 py-0.5 text-[0.625rem] font-bold leading-tight [overflow-wrap:anywhere]
          line-clamp-2 sm:text-xs ${found ? `${found.fill} text-paper` : missed ? 'text-fg-subtle' : 'text-fg-strong'}`}
      >
        {ch.name}
      </span>
    </>
  );

  if (!onPress) return <div role="img" aria-label={describe(ch, mark, keyed, owner, rival)} className={frame}>{body}</div>;
  // A pickable square is always open, so its name needs no status.
  return (
    <button type="button" aria-label={`Pick ${ch.name}`} aria-pressed={selected} onClick={onPress} className={frame}>
      {body}
    </button>
  );
}

// The character's portrait, or their initial over registration crosses when
// the list carried no portrait or it failed to load — remembered per URL, so a
// re-render does not retry a dead link.
function CardArt({ ch, dim, grey }) {
  const [failed, setFailed] = useState(null);
  const tone = `${dim ? 'opacity-40' : ''} ${grey ? 'grayscale' : ''}`;
  if (!ch.imageUrl || failed === ch.imageUrl) {
    return (
      <span aria-hidden="true" className={`plus-grid absolute inset-0 grid place-items-center ${tone}`}>
        <span className="font-display text-3xl font-bold text-fg-subtle sm:text-4xl">
          {(ch.name || '?').slice(0, 1).toUpperCase()}
        </span>
      </span>
    );
  }
  return (
    <img
      src={ch.imageUrl}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(ch.imageUrl)}
      className={`absolute inset-0 h-full w-full object-cover object-[50%_15%] ${tone}`}
    />
  );
}
