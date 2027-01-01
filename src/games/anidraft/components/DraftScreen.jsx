import { useState } from 'react';
import PlayerRow from '../../../shared/components/PlayerRow';
import RoundSplit from '../../../shared/components/RoundSplit';
import RoundHeader from '../../../shared/components/RoundHeader';
import { StartBar } from '../../../shared/components/SetupLayout';
import { Button, Card, Input, Select, TimerBar } from '../../../shared/ui';
import { roleOf } from '../roles';
import { sideWord } from '../copy';
import { MAX_WHY, currentPicker, dealtCard, isBuild, openSlots, pickNo, pickOrder } from '../rules';
import { THEMES, themeOf } from '../themes';
import DealtCard from './DealtCard';
import DraftBoard from './DraftBoard';
import { AllTeams, TeamSheet } from './TeamSheet';

// The draft, one pick at a time — the same screen on the table's one device
// and on every phone online; only `canPick` (is this device holding the pick?)
// and the clock differ.
//
// Two taps a pick: a card on the board, then the role in the bar ("Draft as
// Captain"). The role buttons live in the pinned bar because the board is a
// long scroll on a phone, and the sheet of roles above it would be off screen
// by the time a card near the bottom was chosen.
//
// With random characters there is no board and no first tap: the card that is up
// is the selection, and the bar is where it goes. In a build the slots are the
// theme's parts, so the buttons say "Use their Strength".
//
// The selection is keyed to the pick it was made in, so it cannot outlive the
// pick: online, a clock running out picks for you while a card is selected.
// So is the optional "why them?" line typed with it, which the voters read on
// the ballot: a reason never carries over to the next picker's card.
function nextLine(after, twice, you, nameOf) {
  if (!after) return 'Last pick of the round.';
  if (twice) return you ? 'You pick twice in a row.' : `${nameOf(after)} picks twice in a row.`;
  return you ? 'You’re next.' : `${nameOf(after)} is next.`;
}

export default function DraftScreen({
  game, players, youId = null, canPick, onPick, onReshuffle = null, clock = null,
}) {
  const at = `${game.round}:${game.picks.length}`;
  const [sel, setSel] = useState({ at: null, key: null });
  const random = game.dealFrom === 'random';
  const build = isBuild(game);
  const selected = random ? dealtCard(game)?.key ?? null : sel.at === at ? sel.key : null;
  const [note, setNote] = useState({ at: null, text: '' });
  const why = note.at === at ? note.text : '';

  const picker = currentPicker(game);
  const nameOf = (id) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const mine = picker === youId;
  const { n, of } = pickNo(game);
  const open = openSlots(game, picker);
  const card = game.board.find((c) => c.key === selected) ?? null;
  const after = pickOrder(game.order, game.round)[game.picks.length + 1];
  const roleNames = (slots) => slots.map((i) => roleOf(game.roles[i], game.customRoles).name).join(', ');

  const first = game.picks.length === 0;
  const { question } = themeOf(game.theme);
  const hint = [
    build && !first ? question : null,
    `Round ${game.round + 1}/${game.rounds}.`,
    nextLine(after, after === picker, after === youId, nameOf),
  ].filter(Boolean).join(' ');

  let status;
  if (!canPick) status = `Waiting for ${nameOf(picker)}’s pick.`;
  else if (card) status = build ? `Take ${card.name}’s…` : `Draft ${card.name} as…`;
  else status = open.length < game.roles.length ? `Tap a character on the board. Still to fill: ${roleNames(open)}.` : 'Tap a character on the board.';

  // Beside the board when there is one to scroll; with random characters the other
  // half would be empty, and under the card the bar covered it.
  const sheet = (
    <TeamSheet game={game} playerId={picker} title={mine ? `Your ${sideWord(game)}` : `${nameOf(picker)}'s ${sideWord(game)}`} />
  );

  return (
    <>
      <RoundSplit
        left={(
          <>
            <PlayerRow
              players={game.order.map((id) => players.find((p) => p.id === id)).filter(Boolean)}
              activeId={picker}
              youId={youId}
              label="Teams"
              score={(p) => String(game.scores?.[p.id] ?? 0)}
            />
            <RoundHeader title={mine ? 'Your Pick' : `${nameOf(picker)}'s Pick`} tag={`Pick ${n}/${of}`} hint={hint}>
              {clock && <TimerBar secondsLeft={clock.secondsLeft} fraction={clock.fraction} label="Time to pick" />}
            </RoundHeader>
            {/* First, above everything else: with no board to scroll, who you got is
                the whole decision, and on a phone the bar covers what is below. */}
            {random && <DealtCard card={card} title={mine ? 'You Got' : `${nameOf(picker)} Got`} />}
            {/* Once picking starts, a build's question moves into the header's line. */}
            {build && first && (
              <Card padding="md" className="mb-5 text-center">
                <p className="font-display text-2xl font-bold text-fg-strong">{question}</p>
                <p className="mt-1 text-sm text-fg-helper">Take one thing from each character, then vote on the best build.</p>
                {onReshuffle && (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
                    <label htmlFor="anidraft-round-theme" className="sr-only">Theme</label>
                    <div>
                      <Select id="anidraft-round-theme" value={game.theme ?? ''} onChange={(e) => onReshuffle(e.target.value)}>
                        {THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </Select>
                    </div>
                    {/* Called bare: the click event would arrive as a theme. */}
                    <Button variant="neutral" onClick={() => onReshuffle()}>Shuffle theme</Button>
                  </div>
                )}
              </Card>
            )}
            {!build && onReshuffle && first && (
              <div className="mb-5 flex justify-center">
                <Button variant="neutral" onClick={() => onReshuffle()}>Shuffle roles</Button>
              </div>
            )}
            {!random && sheet}
          </>
        )}
      >
        {random && sheet}
        {!random && (
          <DraftBoard
            game={game}
            players={players}
            youId={youId}
            selected={selected}
            onSelect={canPick ? (key) => setSel({ at, key }) : null}
          />
        )}
        <AllTeams game={game} players={players} youId={youId} activeId={picker} />
      </RoundSplit>
      <StartBar
        width="split"
        status={status}
        ready={canPick}
        // In the pinned bar beside the role buttons, so it is in reach wherever
        // on the board the card was; one line, so the bar stays short.
        field={canPick && card ? (
          <>
            <label htmlFor="anidraft-why" className="sr-only">Why them? (optional)</label>
            <Input
              id="anidraft-why"
              value={why}
              maxLength={MAX_WHY}
              placeholder="Why them? (optional)"
              autoComplete="off"
              className="py-2"
              onChange={(e) => setNote({ at, text: e.target.value })}
            />
          </>
        ) : null}
      >
        {/* Only the role on the button, small: the status line already says
            "Draft <name> as…", and five full "Draft as Agent of Chaos"
            buttons stacked five rows deep over half a phone. The accessible
            name keeps the whole phrase (it contains the visible words), and it
            is what the bots press. */}
        {canPick && card && open.map((i) => {
          const role = roleOf(game.roles[i], game.customRoles).name;
          return (
            <Button
              // By pick, so no button carries over to the next picker.
              key={`${at}:${game.roles[i]}`}
              variant="primary"
              size="sm"
              aria-label={build ? `Use their ${role}` : `Draft as ${role}`}
              onClick={(e) => {
                // The next picker's buttons land under the same thumb, and with
                // no card to tap first a double tap would place theirs too.
                if (random && e.detail > 1) return;
                setSel({ at: null, key: null }); setNote({ at: null, text: '' }); onPick(card.key, i, why);
              }}
            >
              {role}
            </Button>
          );
        })}
      </StartBar>
    </>
  );
}
