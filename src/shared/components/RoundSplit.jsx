// A round in two halves: what is being asked on the left, what to do about it on the
// right. Stacked in that order until `lg`, so a phone and an upright tablet see the
// one column they always did, and a keyboard or screen reader reads the same order at
// every size.
//
// It is for height, not width. On a sideways tablet or a laptop the faces, the heading
// and the prompt used up the screen, and the board or the button they were about
// started under the fold (17 games at five sizes, 2026-12-31). A round that fits in one
// column does not need this.
//
// Put it inside `<Screen width="split">`, with any StartBar at `width="split"` too, so
// the bar's ends line up with the columns. `wide` names the half that gets more room,
// for a board or a picture.
const COLUMNS = {
  none: 'lg:grid-cols-2',
  left: 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]',
  right: 'lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]',
};

export default function RoundSplit({ left, children, wide = 'none' }) {
  return (
    <div className={`lg:grid lg:items-start lg:gap-8 ${COLUMNS[wide]}`}>
      <div className="min-w-0">{left}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
