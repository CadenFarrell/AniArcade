import { useEffect, useRef, useState } from 'react';
import { isArriving } from '../services/moments';
import { playCue } from '../services/sound';
import { prefersStill } from '../utils/motion';
import { usePlayerPortrait } from '../context/tablePortraitsContext';
import { KANA } from '../ui/kanaText';
import { Button, Kana } from '../ui';
import Portrait from './Portrait';
import './Handoff.css';

// Pass the device: the screen every local game shows between players, and the
// one a table sees most. It was six hand-built cards ("Pass the device to /
// Caden / I'm Caden — ready") in four sizes; it is now one panel of the
// next player's character, their name in a black slab across it, so whose go it
// is reads from across the table before anyone has read a word.
//
// The rules every handoff already followed, kept: it names who the device is
// for, it needs a deliberate tap, and it NEVER moves on by itself — the screen
// is useless until the right person is holding it. Nothing secret may appear on
// it (everyone can see it), which is why `note` says what the next person is
// about to do rather than anything about the round.
//
// `kicker` is the line above the panel ("Pass the device", or AniGuess's "Look
// away" when the device stays put and one person turns round instead). The
// button keeps each game's own words — the playtest bots press it by them.
//
// The panel turns over like a card for each new player (`key`), so a glance says the
// turn has moved on. The button is outside it, and never moves or waits. It sounds as it turns, but
// not on a game you came back to, nor under the game's name (matchCall.js), which has the first card's moment.
//
// `compact` sets the face as a square beside the name slab instead of a 4:3
// panel over it, for a handoff drawn INSIDE a round screen, under its scores,
// heading and prompt: AniName's "Start my clock" started at 930px of a Pixel
// 7's 839 with the full panel (playtest 2026-12-10). The face and the slab still
// say whose go it is; a handoff that is the whole screen keeps the full panel. AniTune,
// AniQuiz and AniSketch joined it on 2026-12-31: on a laptop theirs began under the fold.
export default function Handoff({
  player, kicker = 'Pass the device', note = 'Everyone else, look away.', cta, onReady, className = '', compact = false,
}) {
  const portrait = usePlayerPortrait(player);
  const name = player?.name ?? 'the next player';
  const card = player?.id ?? name;
  const [old] = useState(isArriving);
  const turned = useRef(null);
  useEffect(() => {
    if (turned.current === card) return;
    const first = turned.current === null;
    turned.current = card;
    if ((first && old) || prefersStill() || document.querySelector('.match-call')) return;
    playCue('flip');
  }, [card, old]);
  return (
    <section className={`mx-auto w-full max-w-sm ${className}`} aria-label={`${kicker}: ${name}`}>
      {/* A real heading: it is what a screen reader lands on, and what the
          playtest bots name the screen by. */}
      <h2 className="mb-3 flex items-baseline justify-center gap-2 font-display text-sm font-bold text-fg-helper">
        {kicker}
        <Kana className="text-[0.6875rem] text-fg-subtle">{KANA.pass}</Kana>
      </h2>
      <div key={card} className="handoff-card mb-5">
      <div className={`handoff-face relative overflow-hidden rounded-pop border border-ink bg-surface shadow-pop ${compact ? 'flex' : ''}`}>
        <div
          aria-hidden="true"
          className={`relative isolate overflow-hidden bg-surface-2 ${compact ? 'aspect-square w-28 shrink-0 border-r border-ink' : 'aspect-[4/3]'}`}
        >
          <Portrait portrait={portrait} name={name} initialClass={compact ? 'text-5xl' : 'text-8xl'} />
        </div>
        {/* The name slab, across the panel's foot. */}
        <p
          className={`bg-ink px-4 py-2.5 font-display text-4xl font-bold leading-none
            text-paper [overflow-wrap:anywhere] sm:text-5xl
            ${compact ? 'flex min-w-0 flex-1 items-center' : 'border-t border-ink'}`}
        >
          {name}
        </p>
      </div>
      </div>
      {note && <p className="mb-5 text-center text-base text-fg-body">{note}</p>}
      <Button variant="primary" size="xl" fullWidth onClick={onReady}>
        {cta ?? `I'm ${name} — ready`}
      </Button>
    </section>
  );
}
