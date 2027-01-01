import { Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { games } from './registry';
import { playersShort, playersWords } from './playerCounts';
// A plain import, on purpose. Loaded on demand it saved 0.75 KB of the entry,
// but Rolldown then split shared/ui into a second chunk the page preloads:
// about 1 KB more to start with (measured 2026-11-16).
import { markHowToSeen, readAnyHowToSeen, readHowToSeen } from './howToSeen';
import GameLoading from './GameLoading';
import { readFriendInvite, readInvite, stripInvite } from '../shared/utils/inviteLink';
import RecordButton from './RecordButton';
import FriendsButton from './FriendsButton';
import TitleScreen from './TitleScreen';
import { readWelcomeSeen } from './welcomeSeen';
import { markRecordTipSeen, readRecordTip } from './recordTip';
import { boardColumns } from './boardLayout';
import { pinnedFirst, readPinnedGames, togglePinned, writePinnedGames } from './pinnedGames';
import { drawTileCharacters, tileCandidates } from './tileCharacters';
import { usePopularArt } from './usePopularArt';
import { splitTitle } from '../shared/utils/splitTitle';
import { useUniformCaptions } from './useUniformCaptions';
import { markTitleSeen, readTitleSeen } from './titleSeen';
import { useIdleTitle } from './useIdleTitle';
import { useFreshBuild } from './useFreshBuild';
import { useWipe } from './useWipe';
import SurpriseMe from './SurpriseMe';
import { useSurprise } from './useSurprise';
import './scene.css';
import ErrorBoundary from '../shared/components/ErrorBoundary';
import ProfileButton from '../shared/components/ProfileButton';
import TopBar from '../shared/components/TopBar';
import { BACK, useBrowserBack } from '../shared/hooks/useBrowserBack';
import { useProfileStore } from '../shared/context/profileContext';
import { InviteContext } from '../shared/context/inviteContext';
import { TileCharacterContext } from '../shared/context/tileCharacterContext';
import { HowToContext } from '../shared/context/howToContext';
import { CoverGameContext } from '../shared/context/coverGameContext';
import { useWakeLock } from '../shared/hooks/useWakeLock';
import { useAutoRefreshList } from '../shared/hooks/useAutoRefreshList';
import { refreshNotice } from '../shared/utils/refreshNotice';
import { setGameOpen } from '../shared/services/musicState';
import { accountHub } from '../shared/services/accountHub';
import { onlineAvailable } from '../shared/services/onlineAvailable';
import { storage } from '../shared/services/storage';
import { playSound } from '../shared/services/sound';
import { prefersStill } from '../shared/utils/motion';
import { preloadGames } from '../shared/utils/lazyGame';
import {
  CreditsModal, FeedbackModal, HUB_VIEWS, HowToSheet, ListManager, PrivacyModal, ProfilePicker, RecordScreen, FriendsScreen,
  GameInvite, KachiTour, TrophyTip, WelcomeModal,
  SceneGhost,
} from './onDemand';
import { nextGameChoices } from '../shared/utils/handoff';
import { Backdrop, Badge, Banner, Button, GhostButton, HubButton, Icon, Kana, Screen } from '../shared/ui';
import { accentBg, accentGlow } from '../shared/ui/accents';
import { ART } from '../shared/ui/prints';
import PosterWall from '../shared/ui/PosterWall';
import { PosterContext } from '../shared/context/posterContext';
import { MIN_POSTERS, posterPool } from '../shared/utils/posterWall';
import { KANA } from '../shared/ui/kanaText';

// Each game's ink (shared/ui/accents.js), as the solid title bar under its picture. It was a thin
// stripe for a while (and before that the whole marquee, which on paper made
// seven solid colour blocks in a row — a paint chart, not a manga page). The
// stripe was too quiet: every title starts "Ani", every panel is a greyscale
// face, and once the caption box grew over it nothing on the tile said which
// game it was at a glance. A bar under the art is colour where it sorts, and
// the art above stays greyscale. The same ink also sits behind the portrait,
// which is multiplied over it — on hover the picture's light tones take the
// game's colour while its darks stay ink, the hero's sun-disc trick.

// One game on the menu — a manga panel, not a list row. Built on `btn-pop`
// directly rather than <Button>: it needs a full-bleed panel over a two-part
// body, which the plain label-in-a-block Button API does not cover.
const GAME_IDS = games.map((g) => g.id);

// How many tiles across at each width, picked from the roster's size so the
// last row is never one stray game where another count would avoid it
// (boardLayout.js). Fixed for a build, so worked out once here.
const COLS = boardColumns(games.length);
const BOARD_STYLE = {
  '--cols-base': COLS.base,
  '--cols-sm': COLS.sm,
  '--cols-md': COLS.md,
  '--cols-lg': COLS.lg,
  '--cols-xl': COLS.xl,
};

// The footer's links: Feedback, Privacy, Credits. min-h-6 is the 24px floor of
// WCAG 2.5.8, without growing the text — at text-xs the bare link was 16px tall.
const FOOTER_LINK = `focus-pop min-h-6 px-1 font-bold text-fg-body underline decoration-2 underline-offset-2
  hover:text-fg-strong`;

// The record page, the profile screens and the welcome load on demand
// (./onDemand.js, which says why); the idle preload below fetches them with
// the games, so each still opens with no wait.

// A dialog that loads on demand: its own boundary, drawn as a dialog, so a
// chunk that never arrives says so over the page with Reload and Close rather
// than taking the hub down to the root boundary's reset. Nothing while it
// loads: the preload has almost always landed, and a dialog's wait is a frame.
function OnDemandDialog({ subject, onClose, children }) {
  return (
    <ErrorBoundary dialog subject={subject} onBack={onClose}>
      <Suspense fallback={null}>{children}</Suspense>
    </ErrorBoundary>
  );
}

// What a full view's Suspense shows if a tap ever beats that preload (or under
// Data Saver, which skips it). Held back like GameLoading and for its reason:
// a load that lands within a few frames should not flash a screen.
function ViewLoading() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), 200);
    return () => clearTimeout(timer);
  }, []);
  if (!shown) return null;
  return (
    <Screen center width="md" className="text-center">
      <p role="status" className="font-display text-lg font-bold text-fg-body">
        Loading <Kana className="ml-1 text-sm text-fg-subtle">{KANA.loading}</Kana>
      </p>
    </Screen>
  );
}

// The open game's rules, from the top bar — the one place on every screen of a
// game (cover, setup, a round, the lobby, results), so the rules are never more
// than a press away and no game screen had to grow a button. Icon-only on a
// phone, where the bar already holds Hub, a room's code and Leave, and Mute;
// from `sm` up the words show beside it, because a bare ? was easy to miss.
// The words are the aria-label's own, so the name a voice user says is the one
// on screen (WCAG 2.5.3). Styled as the Mute toggle beside it, quiet ink in
// the bar rather than a block that competes with Hub. The cover page has a
// labelled one of its own (shared/context/howToContext.js).
function HowToButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="How to play"
      title="How to play"
      className="focus-pop group flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-pop-sm text-fg-icon
        transition-colors hover:bg-wash hover:text-fg-strong sm:px-2"
    >
      <Icon name="help" className="text-xl" />
      {/* The words take a TEXT role: the button's `fg-icon` is a glyph's 3:1,
          and axe measured these words at 3.4:1 against text's 4.5:1. The icon
          keeps fg-icon so the bar's glyphs stay one quiet weight. */}
      <span aria-hidden="true" className="hidden font-display text-sm font-bold text-fg-subtle group-hover:text-fg-strong sm:inline">
        How to play
      </span>
    </button>
  );
}

// `captioned` is the BOARD's answer, not this tile's: the caption hangs half
// into the tile body, so a tile with one pushes its title down — and if only
// some tiles did, a small list would leave the titles in a row at two heights.
//
// `pinned`/`onPin`: the corner pin (pinnedGames.js). It is a button of its own
// BESIDE the tile, never inside it — a button in a button is invalid HTML and
// leaves a screen reader with one control where there are two — so the
// wrapper carries the board's width and is what the pin is placed against.
function GameCard({ game, character, captioned, onPick, pinned, onPin, lit, index, className = '' }) {
  const ink = accentBg(game.accent);
  // A portrait URL that fails (a dead link in an old import, the CDN down)
  // falls back to the bare panel rather than a broken-image box. Remembered by
  // URL, so the next draw's character gets its own chance.
  const [broken, setBroken] = useState(null);
  const shown = character && character.imageUrl !== broken ? character : null;
  const title = splitTitle(game.title);

  return (
    // `lit` is "Surprise me" going over the board (useSurprise.js): true on the tile it is on,
    // false on the rest, which dim so the light can be followed; null when it is not running.
    <div
      data-tile={game.id}
      data-lit={lit || undefined}
      style={{ '--i': index, '--lift': accentGlow(game.accent) }}
      className={`relative flex rounded-pop ${lit ? 'outline-4 outline-offset-2 outline-pop-pink' : ''}
        ${lit === false ? 'opacity-40' : ''} ${className}`}
    >
      <button
        onClick={() => onPick(game.id)}
        disabled={!game.available}
        // p-0 because the panel bleeds to the tile's edge, and overflow-hidden is
        // what clips it back to rounded-pop. That clips descendants only, so
        // focus-pop's ring and btn-pop's shadow — both on this element — survive.
        className={`btn-pop focus-pop group flex w-full flex-col overflow-hidden bg-surface p-0 text-left
          ${game.available ? 'border-ink' : 'border-line-strong'}`}
      >
        {/* The panel: a character from YOUR list (tileCharacters.js), drawn
            fresh each visit, so no two players' boards look alike, in full colour.
            Greyscale + faded marks a game as unavailable. No profile, or a list
            too small to fill the board, leaves a bare lit panel — never
            a stand-in picture, never the same face twice.

            Square, not 4:3: AniList portraits are 2:3, so a wide panel could only
            ever show a face cut off at the chin. Square shows head and shoulders
            and still keeps the board above a laptop's fold. */}
        <span className="relative w-full">
          <span
            aria-hidden="true"
            className={`relative isolate block aspect-square w-full overflow-hidden border-b border-ink
              bg-surface-2 ${game.available ? '' : 'grayscale opacity-50'}`}
          >
            <span
              className={`absolute inset-0 opacity-0 transition-opacity duration-200
                group-hover:opacity-35 group-focus-visible:opacity-35 ${ink}`}
            />
            {shown ? (
              <img
                src={shown.imageUrl}
                alt=""
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setBroken(shown.imageUrl)}
                // A 2:3 portrait in a square shows its top two thirds, framed a
                // little below the top edge so the hair is not cut. No lazy
                // loading: the board is the first thing the hub paints and
                // these are its pictures.
                className="absolute inset-0 h-full w-full object-cover object-[50%_15%]"
              />
            ) : (
              <span className="glow absolute inset-0 opacity-60" />
            )}
          </span>

          {/* How many can play, in the one corner nothing else uses (the pin has
              the right, the caption the foot). Its words for a screen reader
              are after the title, so the button is still named by its game. */}
          {game.available && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 left-1.5 z-10 flex items-center gap-1 rounded-pop-sm border border-ink
                bg-surface px-1.5 py-0.5 font-display text-xs font-bold leading-4 text-fg-strong"
            >
              <Icon name="players" />
              {playersShort(game.players)}
            </span>
          )}

          {/* The pointer half of the blurb — see blurb-overlay in index.css.
              A sibling of the panel rather than a child of it, because the panel
              is aria-hidden and nesting the text inside would drop it out of the
              button's accessible name.

              Dark over the picture, so it reads over every game's art. */}
          {game.available && (
            <span
              className="blurb-overlay absolute inset-0 flex items-center justify-center
                bg-canvas/90 px-2.5 py-1.5 font-sans text-xs font-normal normal-case leading-4
                tracking-normal text-paper
                group-hover:opacity-100 group-focus-visible:opacity-100"
            >
              {game.blurb}
            </span>
          )}

          {/* Who it is and where from: a manga narration box, paper with an ink
              rule, hung across the panel's bottom edge — half on the picture,
              half on the tile body — so it covers shoulders at most, never a
              face.
              It steps aside while the blurb is up. Decoration like the panel it
              labels, hence aria-hidden: the tile's name is the game. btn-pop sets
              everything in display caps, so the show line opts back out.

              Names WRAP, never truncate — "More Than a Married Couple, But Not
              Lovers" on a 136px tile was an ellipsis players could not read past.
              So the box's foot is pinned a fixed distance into the body (the
              translate below, matched by the bar's pt-6) and a long name grows
              it UPWARD over the picture's lower part, never down into the game
              title. overflow-wrap:anywhere breaks a single word too long for the
              line rather than letting it run out of the box. */}
          {shown && (
            <span
              aria-hidden="true"
              className="absolute right-1.5 bottom-0 left-1.5 z-10 translate-y-[1.125rem]
                rounded-md border border-ink bg-surface px-1.5 py-0.5 text-left [overflow-wrap:anywhere]
                transition-opacity duration-200 group-hover:opacity-0 group-focus-visible:opacity-0"
            >
              {/* Full tile width and the board's shared height (useUniformCaptions),
                  so every box on the board is the same size whatever it holds. */}
              <span data-caption-body="" className="block min-h-[var(--caption-h,0px)]">
                <span className="block font-display text-[0.625rem] font-bold leading-tight text-fg-strong">
                  {shown.name}
                </span>
                {shown.show && (
                  <span className="block font-sans text-[0.5625rem] font-normal normal-case leading-tight tracking-normal text-fg-helper">
                    {shown.show}
                  </span>
                )}
              </span>
            </span>
          )}
        </span>

        {/* The title bar: solid game ink with paper type, the accent contract's
            fill-plus-paper pairing (see Styling in the root CLAUDE.md). A game not
            yet available keeps the plain surface, so colour still means "ready". */}
        <span
          className={`flex w-full flex-1 flex-col px-2.5 pb-2.5 ${captioned ? 'pt-6' : 'pt-2'}
            ${game.available ? `${ink} text-paper` : 'bg-surface-2 text-fg-subtle'}`}
        >
          {/* The split title is drawn for eyes only; the button is named by the
              whole word, so a screen reader hears "AniGuess", not "Ani, Guess". */}
          <span className="sr-only">{game.title}</span>
          {game.available && <span className="sr-only">{`, ${playersWords(game.players)}. `}</span>}
          <span aria-hidden="true" className="font-display font-bold leading-none">
            {/* Full paper, not dimmed: at 11px an opacity-80 prefix fell under
                4.5:1 on the lighter inks (axe, in the playtest's browser layer).
                Size and tracking already make it the quiet half of the title. */}
            {title.prefix && (
              <span className="block text-[0.6875rem]">{title.prefix}</span>
            )}
            <span className="block text-2xl">{title.word}</span>
          </span>
          {/* The touch half of the blurb — see blurb-inline in index.css. A line
              written to fit (`shortBlurb`), because the full one was cut off
              at two lines with no hover to read the rest. No
              reserved height: on a pointer this node is not displayed at all, so
              the tile is shorter there and the overlay above does the work.
              btn-pop makes everything inside display-bold, so body copy has to
              opt back out. */}
          {game.available ? (
            <span
              className="blurb-inline mt-1 font-sans text-xs font-normal
                normal-case leading-4 tracking-normal text-paper"
            >
              {game.shortBlurb}
            </span>
          ) : (
            <span className="mt-1.5">
              <Badge className="hatch [--hatch:var(--color-line)]">Soon</Badge>
            </span>
          )}
        </span>
      </button>

      {/* The pin: top-right of the panel, shown at rest because a phone has no
          hover to reveal it with. Pinned is the FILL — solid ink, paper glyph —
          against a paper chip with an ink rule, so the state is never colour
          alone, and aria-pressed says it to a screen reader. Its name carries the
          game because thirteen buttons called "Pin" are no use read as a list;
          that name contains the title, which is why the tests and the bots that
          find a tile by its title skip a name starting "Pin " (HubScreen.test.jsx,
          playtest/core/generic.js). After the tile in the DOM, so tab order is
          tile then its pin, and z-10 keeps it over the tile's hover blurb.
          No pin on a game that is not available: there is nothing to put first. */}
      {game.available && (
        <button
          type="button"
          data-pin={game.id}
          aria-pressed={pinned}
          aria-label={`Pin ${game.title}`}
          title={pinned ? 'Unpin' : 'Pin to the front'}
          onClick={() => onPin(game.id)}
          className={`focus-pop absolute top-1.5 right-1.5 z-10 grid h-8 w-8 place-items-center
            rounded-pop-sm border border-ink text-base transition-colors
            ${pinned ? 'bg-ink text-paper' : 'bg-surface text-fg-icon hover:text-fg-strong'}`}
        >
          <Icon name="pin" />
        </button>
      )}
    </div>
  );
}

// The banner over the board: the player's own covers, dark on the left where the
// words are, and the page's one h1. Height-capped so the board still sits above a
// laptop's fold — the hub's height is spent on games, and this is the masthead,
// not the content.
function Hero({ onTutorial, onPlayers }) {
  return (
    <section
      className="relative isolate mb-6 h-44 overflow-hidden rounded-3xl border border-ink bg-surface
        sm:mb-8 sm:h-48"
    >
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <PosterWall seed="hub" print={ART.rooftop} />
        <div className="absolute inset-0 bg-linear-to-r from-canvas via-canvas/80 to-canvas/10" />
      </div>
      <div className="flex h-full flex-col justify-center px-5 sm:px-7">
        <Kana className="text-sm text-pop-pink">{KANA.pickGame}</Kana>
        <h1 className="font-display text-4xl font-bold leading-none text-fg-strong sm:text-5xl">
          Pick a game
        </h1>
        <p className="mt-2 text-sm text-fg-body sm:max-w-xs">
          Party games built from your anime list.
        </p>
        {/* Under the words on a phone, which has no room beside them; the corner from `sm`. */}
        <div className="mt-3 sm:absolute sm:right-3 sm:bottom-3 sm:mt-0">
          <SurpriseMe onPlayers={onPlayers}>
            {/* Kachi's tour. It was a word in the footer, where nobody saw it. */}
            <Button size="sm" variant="secondary" className="sm:px-5 sm:py-3" onClick={onTutorial}>
              <Icon name="help" className="mr-2" />
              Tutorial
            </Button>
          </SurpriseMe>
        </div>
      </div>
    </section>
  );
}

// Top-level menu. Picks a game from the registry and hands it the whole screen;
// each game gets an onExit callback to come back here. Also the arcade's only
// frame: the title screen in front of it, the top bar around everything after,
// and the wipe between them.
export default function HubScreen() {
  // An invite link (shared/utils/inviteLink.js) opens its game straight away: no title
  // screen, no menu — the person tapping a link in a group chat wants the
  // room, and the code is already in hand. Read once, here; the effect below
  // takes it off the address bar.
  const [invite, setInvite] = useState(() => readInvite(window.location.search, GAME_IDS));
  // A friend's link (`/?friend=CODE`) opens the Friends page the same
  // way, straight past the title, with the code filled in but nobody added.
  const [friendInvite] = useState(() => (onlineAvailable ? readFriendInvite(window.location.search) : null));
  const [friendsOpen, setFriendsOpen] = useState(friendInvite != null);
  const [friendRequests, setFriendRequests] = useState(0);
  const [invited, setInvited] = useState(false);
  const [titleSeen, setTitleSeen] = useState(() => invite != null || friendInvite != null || readTitleSeen());
  // gameId, not activeId — `activeId` in a profile-aware file means the main
  // profile everywhere else, and two different "active"s in one component is
  // how you end up passing the wrong one.
  const [gameId, setGameId] = useState(() => invite?.gameId ?? null);
  const [showPicker, setShowPicker] = useState(false);
  const [showCredits, setShowCredits] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  // The How to play sheet: the id of the game it is open for, or null. It opens
  // by itself the first time a game is opened on this device (howToSeen.js) —
  // invite links included, since a friend joining by link is the newest player
  // at the table — and from the top bar's button any time after.
  const [howToFor, setHowToFor] = useState(() => (
    invite?.gameId && !readHowToSeen(invite.gameId) ? invite.gameId : null
  ));
  // The feedback box: null when closed, else { gameId } — '' for the arcade
  // itself, a game's id when opened from that game's rules sheet.
  const [feedback, setFeedback] = useState(null);
  // Which profile's anime list is open, or null for the menu. ListManager is a
  // full-height page rather than a dialog, so it gets its own hub view instead
  // of living inside ProfilePicker.
  const [editingListId, setEditingListId] = useState(null);
  // Whose play record is open, and which way back leads: { id, from } where
  // `from` is 'hub' (the top bar's trophy) or 'picker' (a row's trophy). Null for
  // the menu. A full view for ListManager's reason.
  const [recordOf, setRecordOf] = useState(null);
  const { profiles, activeId, activeProfile, saveProfile, reloadProfiles } = useProfileStore();
  const { wipe, wiping } = useWipe();
  // The first-visit welcome (WelcomeModal.jsx): only on a device with no
  // profiles, never over an invite (it already knows what the player came
  // for), and once answered, never again.
  const [welcomeDone, setWelcomeDone] = useState(() => readWelcomeSeen() || invite != null || friendInvite != null);
  const showWelcome = !welcomeDone && Object.keys(profiles).length === 0;
  // Kachi's tour, only when asked for. Opened from the welcome it stands in its
  // place, and the welcome is there again when it ends.
  const [touring, setTouring] = useState(false);

  // The one line that points at the trophy, after a first finished game
  // (recordTip.js). Read again on the way back to the menu, which is when there
  // is a new game to have finished, and when the main profile changes.
  const [recordTip, setRecordTip] = useState(() => readRecordTip(activeId));
  const [recordTipFor, setRecordTipFor] = useState(activeId);
  if (recordTipFor !== activeId) {
    setRecordTipFor(activeId);
    setRecordTip(readRecordTip(activeId));
  }
  const [tipLoaded, setTipLoaded] = useState(false);
  useEffect(() => {
    if (recordTip) TrophyTip.preload().then(() => setTipLoaded(true), () => {});
  }, [recordTip]);
  const endRecordTip = () => {
    markRecordTipSeen();
    setRecordTip(false);
  };
  // Every way into a record. Whoever has opened one has found it: no tip.
  const openRecord = (id, from) => {
    endRecordTip();
    setRecordOf({ id, from });
  };

  // The tile characters: drawn once per visit to the menu, and again whenever
  // the main profile changes (a switch, an import, an edit). Held in state
  // rather than derived in render, so a re-render — a hover, the picker
  // opening — never reshuffles the board under the pointer. The profile check
  // is React's "adjust state while rendering" pattern, not an effect, so the
  // new board paints in the same frame as the new profile.
  //
  // Drawn in the BOARD's order (pins first), because a list too small to fill
  // every tile fills from the front: the pinned games are the ones the player
  // looks at. A pin tapped between draws leaves each face on its game.
  const [pins, setPins] = useState(readPinnedGames);
  const board = useMemo(() => pinnedFirst(games, pins), [pins]);
  const boardIds = () => board.map((g) => g.id);
  // Popular shows stand in until there is a list (usePopularArt.js). All or
  // nothing for the faces: a short list leaves the tiles it cannot fill bare,
  // since strangers among your own characters read as somebody else's list.
  const ownPool = useMemo(() => posterPool(activeProfile), [activeProfile]);
  const ownFaces = useMemo(() => tileCandidates(activeProfile).length > 0, [activeProfile]);
  const ownWall = ownPool.length >= MIN_POSTERS;
  const popular = usePopularArt(!ownWall || !ownFaces);
  const facesFrom = ownFaces ? activeProfile : popular;
  const [tiles, setTiles] = useState(() => drawTileCharacters(facesFrom, boardIds()));
  const [tilesFor, setTilesFor] = useState(facesFrom);
  if (tilesFor !== facesFrom) {
    setTilesFor(facesFrom);
    setTiles(drawTileCharacters(facesFrom, boardIds()));
  }
  // The covers behind every screen, from the same place and redrawn with the faces:
  // on opening the arcade and on each return to the menu, never during a game.
  const [draw, setDraw] = useState(() => Math.random());
  const posters = useMemo(() => ({
    pool: ownWall ? ownPool : posterPool(popular), draw, pending: !ownWall && !popular,
  }), [ownWall, ownPool, popular, draw]);
  const captioned = Object.values(tiles).some(Boolean);
  const boardRef = useUniformCaptions([tiles]);

  // Every game's code, fetched once the menu is up and the browser is idle, so a
  // tap almost never waits on a download. See shared/utils/lazyGame.js. Once per
  // visit: HubScreen stays mounted under every game, and each preload is
  // memoized anyway. Started behind the title screen too — that screen is
  // exactly the idle time this wants.
  useEffect(() => preloadGames(games, { also: HUB_VIEWS.map((v) => v.preload) }), []);

  // What the crew board kept on this device. Groups replaced it (2026-12-26).
  useEffect(() => ['aniarcade_crews', 'aniarcade_crew_outbox'].forEach((key) => storage.removeItem(key)), []);

  // Friends and a signed-in player's save (./online.js). Shows this device online to its
  // friends, and counts requests and group invites for the bar's button.
  useEffect(() => {
    if (!onlineAvailable) return undefined;
    let stop = null;
    let gone = false;
    import('./online').then((m) => {
      if (gone) return;
      stop = m.startOnline((f) => {
        setFriendRequests(f.requests.length + f.groupInvites.length);
        setInvited(f.invites.length > 0);
      });
    }).catch(() => {});
    return () => { gone = true; stop?.(); };
  }, []);

  // Off the address bar once read, so a refresh mid-game does not join the room
  // a second time. replaceState, not a navigation: nothing reloads. Skipping
  // the title is remembered too, so that refresh lands on the hub as any other
  // would. `invite` is the first render's on purpose: this runs once.
  useEffect(() => {
    const stripped = stripInvite(window.location.href);
    if (stripped) window.history.replaceState(window.history.state, '', stripped);
    if (titleSeen) markTitleSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Just in from the start screen: the tiles switch on (scene.css), and the welcome waits until they
  // have. Over by then, or the next view to come back to the board would play it again.
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    if (!arrived) return undefined;
    const id = setTimeout(() => setArrived(false), 1900);
    return () => clearTimeout(id);
  }, [arrived]);
  // The flying tile, ahead of the games' own preload: it is wanted on the first tap.
  useEffect(() => { SceneGhost.preload().catch(() => {}); }, []);

  // The lights and the flight have sounds of their own (SceneGhost.jsx). With neither drawn it is
  // the plain click, and a tap the wipe ignores is silent.
  const openGame = (id) => {
    const game = games.find((g) => g.id === id);
    // A tap that beat the preload: the download starts now, not once the lights are down.
    game.Component.preload().catch(() => {});
    const went = wipe(() => {
      // The list notice has been on the hub while the player picked: seen.
      dismissRefreshed();
      setGameId(id);
      // Drawn only once the tile has landed: it used to open on top of the flight.
      if (!readHowToSeen(id)) setHowToFor(id);
    }, { kind: 'open', game, character: tiles[id] });
    if (went && !SceneGhost.drawn()) playSound('select');
  };
  // Next game, same table (shared/utils/handoff.js): a room's results send this
  // device into another game's room — the host's to create it (`from`, no
  // code), everyone else's to join it (`code`). It rides the invite: the same
  // state an invite link seeds, so ModePicker routes on and RoomSetup acts on
  // it exactly as it does for a link. `leave` runs behind the slab, so the old
  // room's join screen never flashes up as its hook lets go. Never dropped: a
  // wipe already running would ignore it, and a follower that does not follow
  // is stranded in a room everyone else has left.
  //
  // "Join a room" on the Friends page comes through here too, with a code somebody
  // typed: that is as deliberate as a handoff, so it also beats a saved room.
  //
  // A friend's invite too (GameInvite.jsx), which can be into the game that is
  // already open: `visit` is what mounts it afresh there.
  const [visit, setVisit] = useState(0);
  const followTable = ({ gameId: id, code = null, from = null, leave }) => {
    if (!GAME_IDS.includes(id)) return false;
    const swap = () => {
      leave?.();
      setInvite({ gameId: id, code, handoff: { from, create: code == null } });
      setGameId(id);
      setVisit((n) => n + 1);
      if (!readHowToSeen(id)) setHowToFor(id);
    };
    if (!wipe(swap)) swap();
    return true;
  };

  // The game just left keeps its face, because it is seen flying home to its tile. Whoever drew the
  // same character takes the one it would have had.
  const redrawAround = (id) => {
    const next = drawTileCharacters(facesFrom, boardIds());
    const face = tiles[id];
    if (!face) return next;
    const twin = Object.keys(next).find((k) => k !== id && next[k]?.name === face.name);
    return { ...next, ...(twin && { [twin]: next[id] }), [id]: face };
  };
  const backToMenu = () => {
    const went = wipe(() => {
      setGameId(null);
      setInvite(null);
      setHowToFor(null);
      setRecordTip(readRecordTip(activeId));
      setTiles(redrawAround(gameId));
      setDraw(Math.random());
    }, active && { kind: 'close', game: active, character: tiles[gameId] });
    if (went && !SceneGhost.drawn()) playSound('back');
  };

  // A pin moves its tile: to the front, or back to its menu place. Two things
  // follow it there. Focus — React reorders keyed tiles by MOVING DOM nodes,
  // and a moved node that held focus loses it (an unpin moves the tile itself),
  // which drops a keyboard player at the top of the page; so the pin is
  // focused again wherever it landed. And the view — on a phone the tile can
  // jump several rows out of sight, so it is scrolled to, just enough to show
  // it (`nearest`), instantly under reduced motion. `pinNote` is the same news
  // for a screen reader, which hears nothing of a tile moving.
  const [pinMoved, setPinMoved] = useState(null);
  const [pinNote, setPinNote] = useState('');
  const pinGame = (id) => {
    const next = togglePinned(pins, id);
    setPins(next);
    writePinnedGames(next);
    setPinMoved({ id });
    const title = games.find((g) => g.id === id)?.title ?? id;
    setPinNote(next.includes(id) ? `${title} pinned to the front` : `${title} unpinned`);
  };
  useLayoutEffect(() => {
    if (!pinMoved) return;
    const el = document.querySelector(`[data-pin="${pinMoved.id}"]`);
    if (!el) return;
    if (document.activeElement !== el) el.focus({ preventScroll: true });
    el.closest('[data-tile]')?.scrollIntoView?.({ block: 'nearest', behavior: prefersStill() ? 'auto' : 'smooth' });
    // pinMoved is a fresh object each tap, so the same game pinned and
    // unpinned runs this both times.
  }, [pinMoved]);

  const active = games.find((g) => g.id === gameId);
  // The browser's back button (shared/services/browserBack.js). The game's own buttons answer it
  // first; this is the way out while its code is still loading, or if it crashed.
  useEffect(() => {
    const stop = import('../shared/services/browserBack').then((m) => m.startBrowserBack(), () => {});
    return () => { stop.then((f) => f?.()); };
  }, []);
  useBrowserBack(active && backToMenu, BACK.HOME);
  // The rules sheet's opener, for the top bar and the cover's own button
  // (HowToContext). Memoised on the game so the context does not change on
  // every render of the hub.
  const openHowTo = useMemo(() => (active ? () => setHowToFor(active.id) : null), [active]);
  // The screen stays on while a game is open: one call here covers every game,
  // local and online. See useWakeLock.js for why a dimmed phone is a dropped
  // player, not just a dark screen.
  useWakeLock(Boolean(active));
  // The background music plays full on the hub and dips under a game's rounds
  // (shared/services/musicState.js); it has to know a game is open at all.
  useEffect(() => { setGameOpen(Boolean(active)); }, [active]);
  // Every saved profile's list, re-read in the background on open and on
  // coming back after six hours (shared/utils/listRefresh.js). Paused under a
  // game; the notice of what it added waits for the hub.
  const { findings: refreshed, dismiss: dismissRefreshed } = useAutoRefreshList({ paused: Boolean(active) });
  // What another device changed in a signed-in player's save lands only on the plain
  // menu: a game, an open list or a dialog holds a copy it would write back.
  const calm = !(active || editingListId || recordOf || showPicker || showWelcome || friendsOpen);
  useLayoutEffect(() => {
    Object.assign(accountHub, { calm, reload: reloadProfiles });
    if (calm) accountHub.menu?.();
  }, [calm, reloadProfiles]);
  // The plain menu with nothing over it: what may be taken away from under the player.
  const bare = calm && !(touring || showCredits || showPrivacy || feedback);
  // "Surprise me" (./surprise.js). Called off by anything else the player opens.
  const surprise = useSurprise({
    games,
    paused: !bare || !titleSeen,
    onLand: (id) => setPinNote(`Picked ${games.find((g) => g.id === id)?.title}`),
    onPick: openGame,
  });
  // Half an hour without a touch brings the start screen back, with new faces and covers behind it.
  const interruptible = bare && !surprise.lit && !invited;
  useIdleTitle({
    seen: titleSeen,
    allowed: interruptible,
    onAway: () => {
      setTitleSeen(false);
      setTiles(drawTileCharacters(facesFrom, boardIds()));
      setDraw(Math.random());
    },
  });
  // And an open page moves to a new build by itself, from the same two screens only.
  useFreshBuild({ ready: !titleSeen || interruptible });
  const refreshedText = refreshNotice(refreshed, activeId);
  // See shared/context/inviteContext.js. Provided for every open game, invite
  // or not, because the lobby's Share button needs the game's id either way.
  const inviteValue = useMemo(() => (active ? {
    gameId: active.id,
    code: invite?.gameId === active.id ? invite.code : null,
    routed: invite?.routed ?? false,
    markRouted: () => setInvite((i) => (i ? { ...i, routed: true } : i)),
    consume: () => setInvite(null),
    handoff: invite?.gameId === active.id ? invite.handoff ?? null : null,
    nextGames: nextGameChoices(games, active.id),
    follow: followTable,
    // followTable is a fresh closure each render, but everything it reads is
    // state setters, the stable `wipe` and module constants.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  } : null), [active, invite]);
  let content;

  if (!titleSeen) {
    content = (
      <TitleScreen
        door={wiping && SceneGhost.View && <SceneGhost.View {...wiping} />}
        onStart={() => wipe(() => {
          markTitleSeen();
          setTitleSeen(true);
          setArrived(!prefersStill());
        }, { kind: 'enter' })}
      />
    );
  } else if (active) {
    const Game = active.Component;
    // Its own boundary, so a render crash inside one game costs that game
    // rather than the arcade. Without it the root boundary caught everything
    // and the only way out was a reload — which meant any bug in the newest
    // game read to a player as the whole app being broken.
    //
    // Keyed by game id so the caught state cannot outlive the game that
    // produced it; going back to the menu unmounts the boundary anyway, and
    // the key makes that true even if this branch is ever reused.
    content = (
      <TopBar title={active.title} kana={active.kana} end={<HowToButton onClick={openHowTo} />}>
        <ErrorBoundary key={active.id} gameId={active.id} onBack={backToMenu}>
          {/* Inside the boundary, so a game whose code never arrives lands on the
              boundary's reload screen rather than taking down the arcade. */}
          <Suspense fallback={<GameLoading id={active.id} title={active.title} kana={active.kana} accent={active.accent} />}>
            {/* The tapped tile's character, for the game's cover page, and
                the game itself, for the backdrop behind all its screens. */}
            <TileCharacterContext.Provider value={tiles[active.id] ?? null}>
              <CoverGameContext.Provider value={active}>
                {/* Quiet, behind every screen of the game: a round that draws no
                    Backdrop of its own (AniGuess's, AniWave's) was a blank page.
                    A screen that does draw one paints over this. */}
                <Backdrop />
                <InviteContext.Provider value={inviteValue}>
                  <HowToContext.Provider value={openHowTo}>
                    <Game key={visit} onExit={backToMenu} />
                  </HowToContext.Provider>
                </InviteContext.Provider>
              </CoverGameContext.Provider>
            </TileCharacterContext.Provider>
          </Suspense>
        </ErrorBoundary>
      </TopBar>
    );
  } else if (friendsOpen) {
    content = (
      <TopBar>
        <Backdrop />
        <HubButton onClick={() => setFriendsOpen(false)} />
        <ErrorBoundary subject="your friends" onBack={() => setFriendsOpen(false)}>
          <Suspense fallback={<ViewLoading />}>
            <FriendsScreen
              profileName={activeProfile?.name ?? ''}
              friendCode={friendInvite}
              games={games}
              // Behind the slab, so leaving the game lands on the menu.
              onRoom={(room) => followTable({ ...room, leave: () => setFriendsOpen(false) })}
              onBack={() => setFriendsOpen(false)}
            />
          </Suspense>
        </ErrorBoundary>
      </TopBar>
    );
  } else if (recordOf && profiles[recordOf.id]) {
    const fromPicker = recordOf.from === 'picker';
    content = (
      <TopBar>
        <Backdrop />
        <HubButton onClick={() => setRecordOf(null)} />
        {/* A boundary of its own, as a game has: a chunk that never arrives
            (offline before the preload, a tab left open across a deploy) is a
            reload, not the root boundary's reset. */}
        <ErrorBoundary key={recordOf.id} subject="your record" onBack={() => setRecordOf(null)}>
          <Suspense fallback={<ViewLoading />}>
            <RecordScreen
              key={recordOf.id}
              profile={profiles[recordOf.id]}
              games={games}
              backLabel={fromPicker ? '← Profiles' : '← Hub'}
              onBack={() => { setRecordOf(null); if (fromPicker) setShowPicker(true); }}
            />
          </Suspense>
        </ErrorBoundary>
      </TopBar>
    );
  } else if (editingListId) {
    content = (
      <TopBar>
        <Backdrop />
        {/* The same bar control every in-game screen uses. "Hub" is literal
            here — this view IS inside the hub, so leaving it lands on the menu. */}
        <HubButton onClick={() => setEditingListId(null)} />
        {/* The stepping half beside it: Hub leaves the flow, this goes back one
            step to the picker whose pencil was pressed. No `origin` state like
            AniGuess's — the hub has exactly one route in, so back is always the
            picker. Own column (matching ListManager's) so it lines up with the
            heading below, and it carries the pt-20 that clears the top bar. */}
        <div className="mx-auto max-w-2xl px-5 pt-20 sm:px-6">
          <GhostButton back={BACK.STEP} onClick={() => { setEditingListId(null); setShowPicker(true); }}>
            ← Profiles
          </GhostButton>
        </div>
        <ErrorBoundary key={editingListId} subject="the list editor" onBack={() => setEditingListId(null)}>
          <Suspense fallback={<ViewLoading />}>
            <ListManager
              key={editingListId}
              profile={profiles[editingListId] ?? null}
              onProfileUpdated={saveProfile}
              // The id changes with the name, and this view is open by id.
              games={games}
              onRenamed={setEditingListId}
              // The row above clears the bar, so this only needs the gap.
              className="pt-4"
            />
          </Suspense>
        </ErrorBoundary>
      </TopBar>
    );
  } else {
    content = (
      <TopBar
        end={(
          <>
            {/* The record sits in the bar's corner beside whose it is, so the
                page under it is the games and nothing else (RecordButton.jsx). */}
            {/* The Friends page belongs to the device, so it shows with no
                profile too (FriendsButton.jsx). */}
            {onlineAvailable && <FriendsButton onClick={() => setFriendsOpen(true)} requests={friendRequests} />}
            {activeProfile && (
              <RecordButton onClick={() => openRecord(activeProfile.id, 'hub')} />
            )}
            <ProfileButton profile={activeProfile} onOpen={() => setShowPicker(true)} />
          </>
        )}
      >
        <Backdrop />
        {/* xl: the top bar's own width (5xl, 6xl on a wide desktop), which
            seven across needs. */}
        <Screen center width="xl">
          <Hero onTutorial={() => setTouring(true)} onPlayers={surprise.start} />

          {/* The only thing left of the old full-width profile card. It points at
              the bar once and then never appears again. It is also all a player
              who answered the welcome's "Not now" ever hears again (that dialog
              never returns), so it says what works without a list rather than
              leave them to find out game by game. AniWave's text clues and
              AniTag need none by default (wavelength/prefs.js says why that
              default is kept); AniQuiz's "everything" pool and AniFrame's "Any
              popular show" are a setting away. */}
          {!activeProfile && (
            <p className="mb-5 text-sm text-fg-body">
              No list yet? You can play AniWave and AniTag without one. For the rest, press <span className="font-bold">Set profile</span> up
              top to add your anime list.
            </p>
          )}

          {/* Nothing at all if it cannot load: a tip is not worth an error. */}
          {recordTip && tipLoaded && activeProfile && (
            <Suspense fallback={null}>
              <TrophyTip onDismiss={endRecordTip} onOpen={() => openRecord(activeProfile.id, 'hub')} />
            </Suspense>
          )}

          {/* What a pin just did, or what "Surprise me" landed on, for a screen reader (pinGame). Mounted with
              the board and empty until a tap, so it announces changes only. */}
          <p role="status" className="sr-only">{pinNote}</p>

          {/* The board: as many across as boardLayout.js picks for this
              roster at each width (2 on a phone, up to 7 on a wide desktop), so
              it reads at a glance instead of running off the bottom.

              Flex rather than grid because a short last row is CENTRED, which
              a grid cannot do — the rows above set the columns and the
              leftovers sit under the middle. Each tile is an exact fraction of
              the board's width (less 0.1px, so a rounding error can never wrap
              a full row early); the BOARD, not the tile, carries the size cap
              (11.5rem a tile, where AniList's 230px portrait is still sharp),
              because a capped tile would let a whole extra one fit on a row
              and undo the count. */}
          <div
            ref={boardRef}
            style={BOARD_STYLE}
            className={`${arrived ? 'power-on ' : ''}mx-auto flex w-full flex-wrap justify-center gap-[var(--gap)]
              [--gap:0.75rem] sm:[--gap:1rem]
              [--cols:var(--cols-base)] sm:[--cols:var(--cols-sm)] md:[--cols:var(--cols-md)]
              lg:[--cols:var(--cols-lg)] xl:[--cols:var(--cols-xl)]
              max-w-[calc(var(--cols)*11.5rem_+_(var(--cols)_-_1)*var(--gap))]`}
          >
            {board.map((game, i) => (
              <GameCard
                key={game.id}
                index={i}
                game={game}
                character={tiles[game.id]}
                captioned={captioned}
                // A tile tapped while the light is hopping is the player's own pick.
                onPick={(id) => { surprise.stop(); openGame(id); }}
                lit={surprise.lit ? surprise.lit === game.id : null}
                pinned={pins.includes(game.id)}
                onPin={pinGame}
                className="shrink-0 grow-0 w-[calc((100%_-_(var(--cols)_-_1)*var(--gap))/var(--cols)_-_0.1px)]"
              />
            ))}
          </div>

          <p className="mt-8 flex flex-wrap items-center justify-center gap-x-2 text-xs text-fg-subtle">
            {/* On the page, not behind a link: the full sentence opens the
                Credits dialog, but a disclaimer only counts where it is seen.
                It replaced a one-line summary of the credits, which the
                Credits link beside it already leads to. */}
            <span>A fan project, not affiliated with any studio or list site.</span>
            {/* One group, so the links wrap together: on a phone the sentence
                took the first line with one link, and left the other two alone
                on the second. */}
            <span className="flex items-center gap-x-2">
              <button type="button" onClick={() => setFeedback({ gameId: '' })} className={FOOTER_LINK}>
                Feedback
              </button>
              <button type="button" onClick={() => setShowPrivacy(true)} className={FOOTER_LINK}>
                Privacy
              </button>
              <button type="button" onClick={() => setShowCredits(true)} className={FOOTER_LINK}>
                Credits
              </button>
            </span>
          </p>
        </Screen>

        {showPicker && (
          <OnDemandDialog subject="your profiles" onClose={() => setShowPicker(false)}>
            <ProfilePicker
              onClose={() => setShowPicker(false)}
              onEditList={(id) => { setShowPicker(false); setEditingListId(id); }}
              onOpenRecord={(id) => { setShowPicker(false); openRecord(id, 'picker'); }}
            />
          </OnDemandDialog>
        )}
        {showCredits && (
          <OnDemandDialog subject="the credits" onClose={() => setShowCredits(false)}>
            <CreditsModal onClose={() => setShowCredits(false)} />
          </OnDemandDialog>
        )}
        {showPrivacy && (
          <OnDemandDialog subject="the privacy note" onClose={() => setShowPrivacy(false)}>
            <PrivacyModal onClose={() => setShowPrivacy(false)} />
          </OnDemandDialog>
        )}
        {touring && (
          <OnDemandDialog subject="the tour" onClose={() => setTouring(false)}>
            <KachiTour onClose={() => setTouring(false)} />
          </OnDemandDialog>
        )}
        {showWelcome && !arrived && !showPicker && !touring && (
          <OnDemandDialog subject="the welcome" onClose={() => setWelcomeDone(true)}>
            <WelcomeModal onClose={() => setWelcomeDone(true)} onTour={() => setTouring(true)} />
          </OnDemandDialog>
        )}
      </TopBar>
    );
  }

  // Closing marks the game seen, whichever way it closes — "Got it", Escape, or
  // on to the feedback box.
  const sheetGame = games.find((g) => g.id === howToFor && g.id === gameId) ?? null;
  const closeSheet = () => {
    markHowToSeen(howToFor);
    setHowToFor(null);
  };

  return (
    <PosterContext.Provider value={posters}>
      {content}
      {/* Outside the branches: a dialog is fixed over the page whichever view is
          under it, and the feedback box opens from both the menu and a game. */}
      {sheetGame && !wiping && (
        <OnDemandDialog subject="the rules" onClose={closeSheet}>
          <HowToSheet
            game={sheetGame}
            first={!readAnyHowToSeen()}
            onClose={closeSheet}
            onFeedback={() => { closeSheet(); setFeedback({ gameId: sheetGame.id }); }}
          />
        </OnDemandDialog>
      )}
      {feedback && (
        <OnDemandDialog subject="the feedback box" onClose={() => setFeedback(null)}>
          <FeedbackModal games={games} gameId={feedback.gameId} onClose={() => setFeedback(null)} />
        </OnDemandDialog>
      )}
      {/* What the background refresh added, on the hub only (never over a game
          or the title), pinned low so it covers no tile's title bar for long
          and no dialog: z-40 sits under every Modal. */}
      {refreshedText && titleSeen && !active && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto max-w-2xl p-3">
          <Banner tone="success" onDismiss={dismissRefreshed} className="pointer-events-auto shadow-pop">
            <strong className="font-black">Lists updated.</strong> {refreshedText}
          </Banner>
        </div>
      )}
      {invited && titleSeen && (
        <OnDemandDialog subject="your invite" onClose={() => setInvited(false)}>
          <GameInvite
            games={games}
            inGame={Boolean(active)}
            onJoin={({ leave, ...room }) => followTable({
              ...room,
              leave: () => { leave(); setFriendsOpen(false); setRecordOf(null); setEditingListId(null); setShowPicker(false); },
            })}
          />
        </OnDemandDialog>
      )}
      {/* The change of scene. It catches the pointer on purpose: a tap landing on the half-changed
          screen underneath would act on one the player can no longer see. */}
      {wiping && (
        <div
          aria-hidden="true"
          data-wipe=""
          className="lights"
          style={{ '--swap': `${wiping.swapMs}ms`, '--up': `${wiping.upMs}ms` }}
        >
          {SceneGhost.View && wiping.scene?.game && <SceneGhost.View {...wiping} />}
        </div>
      )}
    </PosterContext.Provider>
  );
}
