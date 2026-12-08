// AniFrame's rules. The round — the buzz race, pass-the-device entry, the clock,
// scoring, lives, advancement — is AniTune's, shared in
// shared/showGuess/rules.js: both games are "name the show from a prompt", and
// a second copy of that loop would drift. What is AniFrame's own lives here:
// how far the frame has zoomed out, and the end-of-game awards.
//
// Re-exported whole so every AniFrame caller imports './rules', which is where
// root CLAUDE.md sends anyone changing a game's behaviour.
import { RACE, isRace, hasLives } from '../../shared/showGuess/rules';
import { award, clearBest, clearLeader, tally, times } from '../../shared/utils/awards';

export * from '../../shared/showGuess/rules';

// --- The zoom ------------------------------------------------------------------
//
// The frame opens as a tight crop and widens in steps to the whole shot. The
// steps are the speed bonus made visible, not a second scoring rule: the bonus
// already pays more the earlier a right answer lands, and the crop shows the
// table what "earlier" was worth. A smooth zoom was the other choice and lost —
// a picture always moving is a picture nobody can study, and a step is a moment
// the table notices ("it's wider now").
//
// `at` is the fraction of the answer window at which the step begins; `scale`
// is how far the frame is magnified (1 = the whole frame). Four steps: a detail,
// a region, most of the shot, then all of it with a fifth of the window left.
export const ZOOM_STEPS = [
  { at: 0, scale: 4 },
  { at: 0.3, scale: 2.5 },
  { at: 0.55, scale: 1.6 },
  { at: 0.8, scale: 1 },
];

/** Which zoom step `fraction` (0–1 of the window, or null for none yet) is on. */
export function zoomStep(fraction) {
  if (fraction == null || !Number.isFinite(fraction)) return 0;
  let step = 0;
  for (let i = 0; i < ZOOM_STEPS.length; i++) if (fraction >= ZOOM_STEPS[i].at) step = i;
  return step;
}

/**
 * How far through its answer window the round is, 0–1, at `now` — or null
 * while no window is open. Read off the same fields the rules time answers
 * with, so the crop a player sees and the speed they are scored on are one
 * clock, and online every device derives the same step from the same server
 * instants.
 *
 * A race buzz PAUSES it (the window's `pausedRemainingMs`), exactly as it
 * pauses everyone else's clock: the frame must not widen for the rest of the
 * table while one player types, or a buzz would be a way to show them more.
 */
export function windowFraction(state, now) {
  const windowMs = state?.windowMs;
  if (state?.windowStartAt == null || !windowMs) return null;
  if (state.phase === 'revealed' || state.phase === 'finished') return 1;
  let left;
  if (state.phase === 'buzzed' && state.pausedRemainingMs != null) left = state.pausedRemainingMs;
  else if (state.deadlineAt != null && state.phase !== 'buzzed') left = state.deadlineAt - now;
  else return 1;
  return Math.min(1, Math.max(0, (windowMs - left) / windowMs));
}

/**
 * The crop for a step: the CSS `scale` and the transform-origin that keeps the
 * question's focal point in view. Origin, not translate, because scaling about
 * a point keeps that point where it is — a focus at (0.3, 0.6) stays at 30%/60%
 * of the box at every step, so the widening reads as the camera pulling back
 * rather than panning.
 */
export function cropFor(step, focus) {
  const s = ZOOM_STEPS[Math.max(0, Math.min(ZOOM_STEPS.length - 1, step))];
  const fx = Number.isFinite(focus?.x) ? focus.x : 0.5;
  const fy = Number.isFinite(focus?.y) ? focus.y : 0.5;
  return { scale: s.scale, origin: `${Math.round(fx * 100)}% ${Math.round(fy * 100)}%` };
}

// --- The round's story -----------------------------------------------------------

/**
 * The final screen's superlatives, from the round's log (the shared rules'
 * settle): five good, five roasts, each a clear leader or nothing (a tie drops
 * it). The card (shared/utils/awards.js's pickAwards) shows two of each.
 *
 *   Pixel peeper       the quickest right answer of the game
 *   Freeze frame       the most frames named from the tightest crop (two or more)
 *   Lone witness       the most frames only they got (everyone-guesses modes)
 *   Binge watcher      the most frames in a row got right (three or more)
 *   Final cut          got the last frame (first, or alone)
 *   Needed the full picture   the slowest right answer, after the last zoom (roast)
 *   Wrong channel      a wrong title, quoted (roast)
 *   Watched it, apparently    two or more frames off their own list missed (roast)
 *   Cut from the show  the first knocked out, in Lives (roast)
 *   Blank screen       the most frames left blank, three or more (roast)
 *
 * `windowMs` is the answer window, which places an answer on a zoom step.
 * `titleOf(i)` names frame i; `ownersOf(i)` the ids whose list it came from.
 */
export function frameAwards(log = [], players = [], {
  mode = RACE, windowMs = null, titleOf = () => '', ownersOf = () => [], eliminatedAt = {},
} = {}) {
  const lines = [...(log ?? []).filter(Boolean)].sort((a, b) => a.i - b.i);
  const byId = (id) => players.find((p) => p.id === id) ?? null;
  const on = (i) => (titleOf(i) ? ` on ${titleOf(i)}` : '');
  const secs = (ms) => `${(ms / 1000).toFixed(1)}s`;
  const playing = (id, i) => !(eliminatedAt?.[id] != null && eliminatedAt[id] < i);
  // An answer before the first zoom-out: named from the tightest crop.
  const tight = (ms) => windowMs > 0 && ms >= 0 && ms < ZOOM_STEPS[1].at * windowMs;
  // An answer after the last zoom: the whole frame was showing.
  const whole = (ms) => windowMs > 0 && ms >= ZOOM_STEPS[ZOOM_STEPS.length - 1].at * windowMs;
  const out = [];

  const timed = lines.flatMap((l) => Object.entries(l.got ?? {})
    .filter(([, ms]) => ms >= 0).map(([by, ms]) => ({ by, ms, i: l.i })));
  const fast = clearBest(timed, (t) => t.ms, { dir: 'min' });
  if (fast) {
    out.push(award('Pixel peeper', byId(fast.by), tight(fast.ms)
      ? `Named ${titleOf(fast.i) || 'it'} from the tightest crop, in ${secs(fast.ms)}`
      : `${secs(fast.ms)}${on(fast.i)}`, { weight: 2 }));
  }

  const crops = clearLeader(tally(timed.filter((t) => tight(t.ms)), (t) => t.by), { min: 2 });
  if (crops) out.push(award('Freeze frame', byId(crops.id), `Named ${crops.n} frames before the first zoom-out`, { weight: 3 }));

  if (!isRace(mode) && players.length > 1) {
    const soloLines = lines.filter((l) => Object.keys(l.got ?? {}).length === 1);
    const solo = clearLeader(tally(soloLines, (l) => Object.keys(l.got)));
    if (solo) {
      const l = soloLines.filter((x) => x.got[solo.id] != null).at(-1);
      out.push(award('Lone witness', byId(solo.id), solo.n === 1 && titleOf(l.i)
        ? `The only one to recognise ${titleOf(l.i)}`
        : `The only one to get ${times(solo.n, 'frame')}`, { weight: 2 }));
    }
  }

  const runs = {};
  for (const p of players) {
    let from = null;
    let best = null;
    for (let k = 0; k < lines.length; k++) {
      if (lines[k].got?.[p.id] == null) { from = null; continue; }
      from ??= k;
      if (!best || k - from + 1 > best.n) best = { n: k - from + 1 };
    }
    if (best) runs[p.id] = best.n;
  }
  const binge = clearLeader(runs, { min: 3 });
  if (binge) out.push(award('Binge watcher', byId(binge.id), `${binge.n} frames in a row`));

  const last = lines.at(-1);
  if (last && lines.length > 1) {
    const got = Object.entries(last.got ?? {}).map(([by, ms]) => ({ by, ms }));
    const first = got.length === 1 ? got[0] : clearBest(got.filter((g) => g.ms >= 0), (g) => g.ms, { dir: 'min' });
    if (first) {
      out.push(award('Final cut', byId(first.by), `Got the last frame${titleOf(last.i) ? `, ${titleOf(last.i)}` : ''}`, { weight: 2 }));
    }
  }

  const slow = clearBest(timed, (t) => t.ms);
  if (slow && slow !== fast && whole(slow.ms)) {
    out.push(award('Needed the full picture', byId(slow.by), `Took ${secs(slow.ms)}${on(slow.i)}`, { roast: true }));
  }

  const typed = lines.flatMap((l) => Object.entries(l.miss ?? {})
    .filter(([, text]) => text).map(([by, text]) => ({ by, text, i: l.i })));
  const wrongest = clearLeader(tally(typed, (t) => t.by));
  if (wrongest) {
    const t = typed.filter((x) => x.by === wrongest.id).at(-1);
    out.push(award('Wrong channel', byId(t.by), `Said “${t.text}”${titleOf(t.i) ? ` for ${titleOf(t.i)}` : ''}`, { roast: true }));
  }

  const missedOwn = lines.flatMap((l) => (ownersOf(l.i) ?? [])
    .filter((id) => l.got?.[id] == null && playing(id, l.i)).map((by) => ({ by, i: l.i })));
  const stranger = clearLeader(tally(missedOwn, (m) => m.by), { min: 2 });
  if (stranger) {
    const m = missedOwn.filter((x) => x.by === stranger.id).at(-1);
    out.push(award('Watched it, apparently', byId(stranger.id), titleOf(m.i)
      ? `Missed ${stranger.n} frames off their own list, ${titleOf(m.i)} included`
      : `Missed ${stranger.n} frames off their own list`, { roast: true }));
  }

  if (hasLives(mode) && players.length > 2) {
    const outAt = Object.fromEntries(Object.entries(eliminatedAt ?? {}).filter(([, at]) => Number.isFinite(at)));
    const first = clearLeader(outAt, { dir: 'min' });
    if (first) {
      out.push(award('Cut from the show', byId(first.id), `Out on frame ${first.n + 1}${titleOf(first.n) ? `, ${titleOf(first.n)}` : ''}`, { roast: true }));
    }
  }

  const blank = clearLeader(tally(lines, (l) => l.blank ?? []), { min: 3 });
  if (blank) out.push(award('Blank screen', byId(blank.id), `Left ${blank.n} frames blank`, { roast: true }));
  return out.filter(Boolean);
}
