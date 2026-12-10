/**
 * A round's frame and what goes with it (the clock, the mode's buttons, the
 * reveal): stacked on a phone, side by side from md up. A laptop window is
 * wide and short, so stacking the controls under a 16:9 frame either scrolled
 * the table away from "Someone got it" or, with the frame capped to the
 * height (FrameView `fit`), shrank the picture the whole game is about to
 * ~480px (2026-12-10). Beside it, the frame keeps the window's height. The
 * same move as AniSketch's PadLayout.
 *
 * The column is 20rem: the reveal's rows (name, time, mark, points and their
 * breakdown) and the "Who got it?" grid of two still fit in it, and on a
 * 1280px window the frame keeps ~550px. Its first child's top margin is
 * dropped there so the column starts level with the frame.
 */
export default function FrameLayout({ frame, children }) {
  return (
    <div className="md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:items-start md:gap-6">
      {frame}
      <div className="md:mt-4 md:[&>*:first-child]:mt-0">{children}</div>
    </div>
  );
}
