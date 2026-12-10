import { useState } from 'react';
import { cropFor, ZOOM_STEPS } from '../rules';
import { Icon } from '../../../shared/ui';

/**
 * The frame: one episode still in a 16:9 panel, magnified on the question's
 * focal point and widening by step (rules.ZOOM_STEPS). The parent decides the
 * step from the answer window, so this only draws it.
 *
 * The image is the streaming site's CDN link from the stills pack, loaded as a
 * plain <img> with no referrer — the way every AniList portrait in the arcade
 * loads. Its alt text says only what it is: naming the show would be the answer.
 *
 * The zoom is a `scale` on the <img> inside an overflow-hidden box, never on
 * Screen (a transformed ancestor breaks `fixed` descendants). It eases between
 * steps only where motion is allowed; with reduced motion each step simply
 * lands.
 *
 * `hidden` covers the frame (pass the device: between hands, nobody may see
 * it). `onLoad` is the moment the round may start timing — the frame is on
 * screen — and `onError` says this device will never show it, so the caller
 * can still let the room go on.
 */
export default function FrameView({ question, step = 0, revealed = false, hidden = false, hiddenNote, onLoad, onError }) {
  // Keyed by the frame, so the next question starts unloaded without an effect.
  const [status, setStatus] = useState({ url: null, state: 'loading' });
  const state = status.url === question?.stillUrl ? status.state : 'loading';
  const shown = revealed ? ZOOM_STEPS.length - 1 : step;
  const { scale, origin } = cropFor(shown, question?.focus);

  return (
    <div className="mt-4">
      <div className="relative aspect-video w-full overflow-hidden border-[3px] border-ink bg-ink shadow-pop-sm">
        {question?.stillUrl && state !== 'failed' && (
          <img
            key={question.stillUrl}
            src={question.stillUrl}
            alt={revealed ? `A frame from ${question.animeTitle}` : 'A frame from the episode — which anime is it?'}
            referrerPolicy="no-referrer"
            decoding="async"
            draggable={false}
            onLoad={() => { setStatus({ url: question.stillUrl, state: 'loaded' }); onLoad?.(); }}
            onError={() => { setStatus({ url: question.stillUrl, state: 'failed' }); onError?.(); }}
            className={`h-full w-full select-none object-cover motion-safe:transition-transform motion-safe:duration-500 ${
              hidden ? 'invisible' : ''}`}
            style={{ transform: `scale(${scale})`, transformOrigin: origin }}
          />
        )}
        {/* The speed lines are a layer of their own, under the words: the
            utility's mask clears the middle of whatever carries it, children
            included, so on the panel itself it erased the note and left a
            black hole where "Get ready… 3" should be. */}
        {hidden && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface-2 p-4 text-center">
            <div aria-hidden="true" className="speed-lines absolute inset-0 opacity-25" />
            <span className="relative text-4xl text-fg-strong"><Icon name="eye-off" /></span>
            <p className="relative font-display text-lg font-bold uppercase tracking-wide text-fg-strong">{hiddenNote ?? 'Frame hidden'}</p>
          </div>
        )}
        {!hidden && state === 'loading' && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface-2">
            <p className="text-sm text-fg-subtle">Loading the frame…</p>
          </div>
        )}
        {!hidden && state === 'failed' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-surface-2 p-4 text-center">
            <div aria-hidden="true" className="speed-lines absolute inset-0 opacity-25" />
            <p className="relative font-display text-lg font-bold uppercase tracking-wide text-fg-strong">This frame didn’t load</p>
            <p className="relative text-sm text-fg-body">The rest of the table can still play it, or skip it below.</p>
          </div>
        )}
      </div>

      {/* Where the zoom is, as pips: so "it's about to widen" is something the
          table can see coming, and a still frame never reads as a stuck one. */}
      {!hidden && !revealed && (
        <div className="mt-2 flex items-center justify-center gap-1.5" role="img" aria-label={`Zoom ${shown + 1} of ${ZOOM_STEPS.length}`}>
          {ZOOM_STEPS.map((s, i) => (
            <span key={s.at} className={`h-2 w-6 border-2 border-ink ${i <= shown ? 'bg-ink' : 'bg-surface'}`} />
          ))}
        </div>
      )}
    </div>
  );
}
