// Kachi, the arcade's guide: the girl on the logo, with a name (Japanese for "a
// win") and a manner — an arcade regular who is sure she'd beat you. Caden's pick,
// 2026-12-31. The pictures are FALLiNG_AiR's own expressions (ui/credits.js, LOGO);
// none is generated, and a new face is another cut from that pack.
//
// She stands beside a line that has a job already: the welcome, an empty page, a tip.
// How she talks is in .claude/rules/copy.md: the instruction first and plain, then at
// most one short cocky sentence. Not a mascot for every screen: she is a treat while
// she is rare.
//
// Her own file, not the shared/ui barrel, which is the hub's startup bundle; and only
// classes the hub already uses, because its styles sit at their budget (.size-limit.js).
// ErrorBoundary draws her face itself: it renders with as little as it can.

/** `face`: wink, grin, happy, worry or surprise (public/kachi/). Decoration: the words carry it. */
export function KachiFace({ face = 'wink', className = 'h-16 w-16' }) {
  return (
    <img
      src={`/kachi/${face}.webp`}
      alt=""
      width="64"
      height="64"
      className={`shrink-0 rounded-pop-sm ${className}`}
    />
  );
}

export default function Kachi({ face, className = '', children }) {
  return (
    <div className={`flex items-start gap-3 text-left ${className}`}>
      <KachiFace face={face} />
      <div className="min-w-0 flex-1">
        <p className="font-display text-sm font-bold text-pop-pink">Kachi</p>
        <p className="text-fg-body">{children}</p>
      </div>
    </div>
  );
}
