import { useState } from 'react';
import { Icon } from '../../../shared/ui';
import { TEAM_STYLE } from './teamStyle';

// The 5×5 board, framed by each team's goal: Red's rails down both sides (it
// crosses left to right), Blue's along the top and bottom. Every screen of the
// game draws it, in one of three modes:
//
//   view   nothing to press — the table watching, the results recap
//   pick   the team on turn choosing a square: the squares it may claim are
//          buttons named "Pick <name>", everything else is a picture
//   plant  a clue-giver choosing trap squares, buttons named "Trap <name>"
//
// `keyView` ({ team, footing, traps }) overlays a clue-giver's secret — their
// footing ringed in the team's ink and the traps they planted — and is passed
// ONLY on that clue-giver's own screen. Locally that means between a handoff
// and its "hide"; online, on their own phone.
//
// `reveal` ({ red?, blue? }, each `{ footing, traps }`) is the results
// screen's: both keys, once the game is over and they are secrets no more.
// A team's footing is an outlined chip in its ink (a claim is a SOLID one), a
// trap it planted a skull in its ink.
//
// A claimed square takes its team's ink AND texture AND letter, rubble is
// greyed with a ✗ (a miss) or a skull (a sprung trap), and each square's
// accessible name says all of it, so nothing on the board is colour alone.
export default function TurfBoard({
  board, marks, mode = 'view', canPick, selected = null, onSelect, keyView = null,
  planted = null, onTogglePlant, reveal = null, className = '',
}) {
  const footing = keyView ? new Set(keyView.footing ?? []) : null;
  const fresh = new Set(keyView?.fresh ?? []);
  const traps = new Set(planted ?? keyView?.traps ?? []);
  const shown = ['red', 'blue'].map((team) => ({
    team,
    footing: new Set(reveal?.[team]?.footing ?? []),
    traps: new Set(reveal?.[team]?.traps ?? []),
  }));
  return (
    // max-w-md: at max-w-xl the board ran ~710px tall and past the bottom of an
    // 800px laptop window. A phone is narrower than either, so it is unchanged.
    <div className={`mx-auto mb-5 w-full max-w-md ${className}`}>
      <div className="grid grid-cols-[0.6rem_minmax(0,1fr)_0.6rem] grid-rows-[0.6rem_auto_0.6rem] gap-1.5">
        <span />
        <Rail team="blue" />
        <span />
        <Rail team="red" />
        <ol aria-label="Board" className="grid grid-cols-5 gap-1 sm:gap-1.5">
          {board.map((ch, i) => (
            <li key={ch.id ?? i} className="min-w-0">
              <Cell
                ch={ch}
                mark={marks[i]}
                mode={mode}
                pickable={mode === 'pick' && marks[i] == null && Boolean(canPick?.(i))}
                plantable={mode === 'plant' && marks[i] == null}
                selected={selected === i}
                keyTeam={keyView?.team ?? null}
                footing={footing?.has(i) ?? false}
                fresh={fresh.has(i)}
                trapped={traps.has(i)}
                revealed={reveal ? shown.map((s) => ({ team: s.team, footing: s.footing.has(i), trap: s.traps.has(i) })) : null}
                onPress={() => (mode === 'plant' ? onTogglePlant?.(i) : onSelect?.(i))}
              />
            </li>
          ))}
        </ol>
        <Rail team="red" />
        <span />
        <Rail team="blue" />
        <span />
      </div>
      <p className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-fg-helper">
        <span><strong className={TEAM_STYLE.red.text}>Red</strong> crosses left to right</span>
        <span><strong className={TEAM_STYLE.blue.text}>Blue</strong> crosses top to bottom</span>
      </p>
      {/* What the marks on a key mean, wherever a key is shown: the skull went
          unexplained on the clue-giver's screen. */}
      {keyView && (
        <p className="mt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-fg-helper">
          <span className="flex items-center gap-1">
            <span aria-hidden="true" className={`grid h-4 w-4 place-items-center rounded-md border border-ink text-[9px] text-paper ${TEAM_STYLE[keyView.team].fill}`}>
              <Icon name="check" />
            </span>
            Ringed: your safe squares
          </span>
          <span className="flex items-center gap-1">
            <span aria-hidden="true" className="grid h-4 w-4 place-items-center rounded-md border border-ink bg-ink text-[9px] text-paper">
              <Icon name="skull" />
            </span>
            Your traps
          </span>
          {fresh.size > 0 && <span>NEW: your new safe squares</span>}
        </p>
      )}
      {reveal && (
        <p className="mt-1 text-center text-xs text-fg-helper">
          Outlined letters: each team’s safe squares. Skulls: the traps each team planted.
        </p>
      )}
    </div>
  );
}

function Rail({ team }) {
  const s = TEAM_STYLE[team];
  return <span aria-hidden="true" className={`block rounded-pop border border-ink ${s.fill} ${s.texture}`} />;
}

function describe(ch, mark, { footing, trapped, fresh, revealed }) {
  const parts = [ch.name];
  if (mark === 'red' || mark === 'blue') parts.push(`claimed by ${TEAM_STYLE[mark].name}`);
  else if (mark === 'miss') parts.push('blocked');
  else if (mark === 'trap') parts.push('trap sprung');
  else {
    if (footing) parts.push(fresh ? 'safe for your team, new' : 'safe for your team');
    if (trapped) parts.push('trap planted');
  }
  for (const r of revealed ?? []) {
    if (r.footing) parts.push(`${TEAM_STYLE[r.team].name}’s safe square`);
    if (r.trap && mark !== 'trap') parts.push(`${TEAM_STYLE[r.team].name}'s trap`);
  }
  return parts.join(', ');
}

function Cell({ ch, mark, mode, pickable, plantable, selected, keyTeam, footing, fresh, trapped, revealed, onPress }) {
  const claimed = mark === 'red' || mark === 'blue' ? TEAM_STYLE[mark] : null;
  const rubble = mark === 'miss' || mark === 'trap';
  // A mark that changed while this square was on screen lands — a claim's ink
  // floods in and its letter stamps down, a scorch burns in. Only a CHANGE:
  // the board remounts on every screen of a turn, and replaying every mark
  // each time would turn the board into noise. Compared during render, the
  // arcade's pattern for state that follows a prop.
  const [seenMark, setSeenMark] = useState(mark);
  const [landed, setLanded] = useState(false);
  if (seenMark !== mark) {
    setSeenMark(mark);
    setLanded(mark != null);
  }
  const keyed = keyTeam && mark == null;
  const interactive = pickable || plantable;
  const label = describe(ch, mark, { footing: keyed && footing, trapped: mark == null && trapped, fresh, revealed });

  // An open square the team cannot reach this turn takes a DASHED soft rule:
  // a shape, not just a lighter line, since without portraits the weight of
  // the border was the only difference and it read as barely one.
  const unreachable = mode === 'pick' && !pickable && mark == null;
  const frame = `relative flex w-full flex-col overflow-hidden border-2 bg-surface text-left
    ${unreachable ? 'border-dashed border-line-loud' : 'border-ink'}
    ${selected ? 'ring-3 ring-focus ring-offset-2 ring-offset-canvas' : ''}
    ${interactive ? 'btn-pop focus-pop cursor-pointer shadow-pop-sm' : ''}`;

  const body = (
    <>
      <span className="relative isolate block aspect-square w-full overflow-hidden border-b border-ink bg-surface-2">
        <CardArt
          ch={ch}
          // Pictures dim, never text: an opacity over the name would take it
          // under 4.5:1. A clue-giver's non-footing squares dim so their route
          // stands out; so do squares a team cannot reach this turn.
          dim={rubble || (keyed && !footing) || unreachable}
          grey={Boolean(claimed) || rubble}
        />
        {claimed && (
          <>
            <span aria-hidden="true" className={`absolute inset-0 ${claimed.fill} opacity-75 mix-blend-multiply ${landed ? 'curtain-in' : ''}`} />
            <span aria-hidden="true" className={`absolute inset-0 ${claimed.texture}`} />
            <span
              aria-hidden="true"
              style={landed ? { animationDelay: '260ms' } : undefined}
              className={`absolute top-1 left-1 grid h-6 w-6 place-items-center rounded-md border border-ink ${claimed.fill}
                font-display text-sm font-bold leading-none text-paper ${landed ? 'stamp-in' : ''}`}
            >
              {claimed.letter}
            </span>
          </>
        )}
        {rubble && (
          <span aria-hidden="true" className={`plus-grid absolute inset-0 grid place-items-center bg-surface-2/70 ${landed ? 'curtain-in' : ''}`}>
            <span
              style={landed ? { animationDelay: '300ms' } : undefined}
              className={`grid h-8 w-8 place-items-center rounded-pop-sm border border-ink text-lg text-paper sm:h-10 sm:w-10 sm:text-2xl
                ${mark === 'trap' ? 'bg-pop-amber' : 'bg-ink'} ${landed ? 'stamp-in' : ''}`}
            >
              <Icon name={mark === 'trap' ? 'skull' : 'cross'} />
            </span>
          </span>
        )}
        {keyed && footing && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 ring-4 ring-inset ${TEAM_STYLE[keyTeam].ring}`}
          />
        )}
        {keyed && footing && (
          <span
            aria-hidden="true"
            className={`absolute right-1 bottom-1 grid h-5 w-5 place-items-center rounded-md border border-ink
              ${TEAM_STYLE[keyTeam].fill} text-xs text-paper`}
          >
            <Icon name="check" />
          </span>
        )}
        {keyed && footing && fresh && (
          <span
            aria-hidden="true"
            className="absolute top-1 right-1 rounded-md border border-ink bg-surface px-1 font-display text-[10px] font-bold
              leading-tight text-fg-strong"
          >
            New
          </span>
        )}
        {revealed && (
          <span aria-hidden="true" className="absolute right-1 bottom-1 flex gap-0.5">
            {revealed.filter((r) => r.footing).map((r) => (
              <span
                key={`f-${r.team}`}
                className={`grid h-5 w-5 place-items-center border-2 bg-surface font-display text-[10px] font-bold
                  leading-none ${TEAM_STYLE[r.team].border} ${TEAM_STYLE[r.team].text}`}
              >
                {TEAM_STYLE[r.team].letter}
              </span>
            ))}
            {revealed.filter((r) => r.trap && mark !== 'trap').map((r) => (
              <span key={`t-${r.team}`} className={`grid h-5 w-5 place-items-center rounded-md border border-ink text-[10px] text-paper ${TEAM_STYLE[r.team].fill}`}>
                <Icon name="skull" />
              </span>
            ))}
          </span>
        )}
        {mark == null && trapped && (
          <span
            aria-hidden="true"
            className="absolute top-1 left-1 grid h-6 w-6 place-items-center rounded-md border border-ink bg-ink text-sm text-paper"
          >
            <Icon name="skull" />
          </span>
        )}
      </span>
      <span
        className={`min-h-[2.4em] px-1 py-0.5 text-[10px] font-bold leading-tight [overflow-wrap:anywhere]
          line-clamp-2 sm:text-xs ${claimed ? `${claimed.fill} text-paper` : rubble ? 'text-fg-subtle' : 'text-fg-strong'}`}
      >
        {ch.name}
      </span>
    </>
  );

  if (!interactive) {
    return <div role="img" aria-label={label} className={frame}>{body}</div>;
  }
  // A pickable square is always open, so its name needs no status; a square
  // being trapped says whether it is the planter's own footing, the one thing
  // the clue-giver weighs when choosing.
  const name = plantable ? `Trap ${ch.name}${keyed && footing ? ', safe for your team' : ''}` : `Pick ${ch.name}`;
  return (
    <button
      type="button"
      aria-label={name}
      aria-pressed={selected || (plantable && trapped)}
      onClick={onPress}
      className={frame}
    >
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
