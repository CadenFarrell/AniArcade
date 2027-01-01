import { useEffect, useRef, useState } from 'react';
import { playSound } from '../shared/services/sound';
import { Button, Icon, Kana } from '../shared/ui';
import { usePosters } from '../shared/context/posterContext';
import { ART } from '../shared/ui/credits';
import { KANA } from '../shared/ui/kanaText';
import PosterWall from '../shared/ui/PosterWall';
import { MIN_POSTERS } from '../shared/utils/posterWall';
import './TitleScreen.css';

// The attract screen: what the arcade shows before anybody has pressed a button,
// and again after half an hour away (titleSeen.js).
//
// It earns its one extra tap twice over. It is the arcade's cover — the screen
// that says what this is before the menu asks you to choose — and PRESS START is
// the user gesture the sound engine needs: browsers will not start audio until
// the page has been interacted with, so without this the hub's first tap would
// be the one sound nobody hears.
//
// ONE PLACE, not a pile of layers (Caden, 2026-12-31: the parts felt "plastered on with no
// reason"). It is Kachi's arcade at night, and everything on it is something in that room: the
// player's own covers are the back wall, the title is the sign hung from the ceiling, she stands
// behind the counter, and Press start is on the counter. One light, hers, falls on all of it.
// Anything added here has to be a thing in the room too. TitleScreen.css is where it all stands.
//
// The wall is popular shows' on a first visit, and with neither it is the Great Wave in neon,
// with its credit line on the counter.
//
// Kachi is silent here. She is the girl on the logo, so the logo itself is not here too. Her own
// <img>, never Kachi.jsx, which would bring that file into the startup bundle.
//
// `door` is there once Press start is pressed: the way in, behind her (Doorway.jsx).
const PRINT = ART.wave;

export default function TitleScreen({ onStart, door }) {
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
    <main className={`title-screen ${door ? 'walk-in' : ''}`}>
      <div className="title-room">
        <div aria-hidden="true" className="title-wall">
          <PosterWall seed="title" print={PRINT} />
        </div>
        {door}
        {!noKachi && (
          <img src="/kachi/title-wink-3.webp" alt="" width="1000" height="1400" onError={() => setNoKachi(true)} className="title-kachi" />
        )}
        <div className="title-sign">
          <h1>
            <span>Ani</span> <span>Arcade</span>
          </h1>
          <Kana className="title-kana">{KANA.arcade}</Kana>
        </div>
      </div>

      <div className="title-counter">
        <div className="title-front">
          <p>Party games about the anime you’ve watched. Play on one device or online.</p>
          <Button ref={startRef} size="xl" sound={null} onClick={start} className="min-w-56">
            <Icon name="play" className="attract-blink mr-2" />
            Press start
          </Button>
        </div>
        {printShows && (
          <p className="title-credit">
            Art: {PRINT.artist}, <cite>{PRINT.title}</cite>, {PRINT.date}, {PRINT.source}, public domain.
          </p>
        )}
      </div>
    </main>
  );
}
