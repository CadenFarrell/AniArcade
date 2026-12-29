// Notices a song that should be sounding and is not.
//
// AnimeThemes' CDN can stop answering partway through a file. The browser then
// fires no `error`: play() just never settles, or the sound stops with the element
// still calling itself playing. The clip players' load timeouts only covered the
// time before the song's length was known, so a phone that stalled after that sat
// on "Get ready…" in silence, with the menu music still going, since nothing had
// sounded to stop it (game night, 2026-12-28).
//
// The one thing that tells them apart is whether currentTime moves.
const CHECK_MS = 500;
// Long enough for an ordinary rebuffer to sort itself out.
export const SILENT_MS = 5000;

/**
 * Calls `onStall` after SILENT_MS of `audio` standing still while `active()` says it
 * should be playing, and starts counting again. Returns its stop function.
 * Counts checks rather than reading a clock, so a laptop waking from sleep is not a stall.
 */
export function watchForStall(audio, active, onStall) {
  let last = audio.currentTime;
  let still = 0;
  const id = setInterval(() => {
    const now = audio.currentTime;
    if (!active() || now !== last) {
      last = now;
      still = 0;
      return;
    }
    still += CHECK_MS;
    if (still < SILENT_MS) return;
    still = 0;
    onStall();
  }, CHECK_MS);
  return () => clearInterval(id);
}
