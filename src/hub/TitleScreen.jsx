import { useEffect, useRef, useState } from 'react';
import { playSound } from '../shared/services/sound';
import { Button, Icon, Kana } from '../shared/ui';
import { usePosters } from '../shared/context/posterContext';
import { ART } from '../shared/ui/credits';
import { KANA } from '../shared/ui/kanaText';
import PosterWall from '../shared/ui/PosterWall';
import { MIN_POSTERS } from '../shared/utils/posterWall';
import './TitleScreen.css';

// The attract screen: what the arcade shows before anybody has pressed a button.
// Once per browser session (titleSeen.js), so it greets a fresh visit and stays
// out of the way of a refresh.
//
// It earns its one extra tap twice over. It is the arcade's cover — the screen
// that says what this is before the menu asks you to choose — and PRESS START is
// the user gesture the sound engine needs: browsers will not start audio until
// the page has been interacted with, so without this the hub's first tap would
// be the one sound nobody hears.
//
// Behind it, the player's own covers (PosterWall), dark on the left where the
// words are, or popular shows' on a first visit. With neither it is the Great Wave
// in neon, with its credit line under it.
//
// Kachi stands in front of them, big and silent (Caden, 2026-12-31): the one place her
// whole scarf shows. She is the girl on the logo, so the logo itself is not here too. Her own
// <img>, never Kachi.jsx, which would bring that file into the startup bundle. Where she
// stands on each shape of screen is TitleScreen.css.
const PRINT = ART.wave;

export default function TitleScreen({ onStart }) {
  const startRef = useRef(null);
  const [noKachi, setNoKachi] = useState(false);
  const { pool, pending } = usePosters();
  const printShows = pool.length < MIN_POSTERS && !pending;

  // Focused on arrival, so Enter or Space starts the arcade with no pointer at
  // all — the way an attract screen answers any button.
  useEffect(() => {
    startRef.current?.focus();
  }, []);

  const start = () => {
    playSound('start');
    onStart();
  };

  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-canvas">
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <PosterWall seed="title" print={PRINT} />
        <div className="absolute inset-0 bg-linear-to-r from-canvas from-10% via-canvas/70 to-canvas/0" />
        <div className="absolute inset-0 bg-linear-to-t from-canvas via-transparent to-canvas/40" />
        {!noKachi && (
          <img src="/kachi/title-wink-3.webp" alt="" width="1000" height="1400" onError={() => setNoKachi(true)} className="title-kachi" />
        )}
      </div>

      <Kana
        vertical
        className="title-kana absolute top-6 right-4 hidden text-3xl text-fg-strong sm:block lg:text-4xl"
      >
        {KANA.arcade}
      </Kana>

      <div className="title-words flex flex-1 flex-col justify-center px-6 py-10 sm:px-12 lg:px-20">
        <h1 className="font-display font-bold leading-[0.9] text-fg-strong">
          <span className="block text-6xl sm:text-8xl">Ani</span>
          <span className="relative isolate block w-fit text-6xl sm:text-8xl">
            Arcade
            <span aria-hidden="true" className="slash absolute -bottom-1 left-0 -z-10 h-[0.2em] w-full" />
          </span>
        </h1>
        <p className="mt-6 max-w-xs text-lg text-fg-body">
          Party games about the anime you’ve watched. Play on one device or online.
        </p>

        <div className="mt-10">
          <Button ref={startRef} size="xl" sound={null} onClick={start} className="min-w-56">
            <Icon name="play" className="attract-blink mr-2" />
            Press start
          </Button>
        </div>

        <div aria-hidden="true" className="mt-10 flex items-center gap-3">
          <span className="font-display text-sm font-bold text-fg-subtle">2026</span>
          <span className="hatch h-3 w-24 [--hatch:var(--color-ink)]" />
          <Kana className="text-xs text-fg-subtle">{KANA.start}</Kana>
        </div>
      </div>

      {printShows && (
        <p className="px-6 pb-4 text-xs text-fg-subtle sm:px-12 lg:px-20">
          Art: {PRINT.artist}, <cite>{PRINT.title}</cite>, {PRINT.date}, {PRINT.source}, public domain.
        </p>
      )}
    </main>
  );
}
