/**
 * A live turn's pad and what goes with it: stacked on a phone, side by side
 * from md up. A laptop window is wide and short, so stacking the controls
 * under the pad either scrolled the drawer away from "<name> got it" or, with
 * the pad capped to the height (SketchCanvas `fit`), shrank it to a 260px
 * stamp in a 670px column. Beside it, the pad keeps the window's height.
 *
 * The side column is fixed at 18rem: the toolbar wraps to fit it, and two
 * "<name> got it" buttons still sit side by side.
 */
export default function PadLayout({ pad, children }) {
  return (
    <div className="md:grid md:grid-cols-[minmax(0,1fr)_18rem] md:items-start md:gap-6">
      {pad}
      <div>{children}</div>
    </div>
  );
}
