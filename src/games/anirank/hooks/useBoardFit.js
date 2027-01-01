import { useLayoutEffect } from 'react';
import { setFormat } from '../tiers';
import { SIDE_FROM, cardWidth, fitCard, pageScale } from '../utils/boardFit';

// Sizes the cards so every row is on screen at once, beside or above the
// unplaced ones (Caden, 2026-12-27).
//
// The size goes on the page as CSS variables (TierBoard.css reads them), so the
// board, the strip and the card in the air are always one size, and a resize
// draws nothing again. Counted from the REAL list, never the draft a drag
// draws: cards that shrank as one was carried over a full row would move the
// place being aimed at.

// Under the board's rows: its card's padding, and a little page.
const BELOW = 32;
// The strip under the board, apart from its cards: handle, heading, padding.
const STRIP_CHROME = 118;
// What Tiers has that Ranking does not: the letter beside a row, and the padding
// and borders round each row (TierBoard.css).
const LETTER = 72;
const ROW_EDGES = 21;
const VARS = ['--card-h', '--card-w', '--card-art', '--card-lines', '--card-break'];

export function useBoardFit({ board, list, ranked, editing }) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const node = board.current;
    // The controls of "Edit rows" are taller than any card: the size stays put.
    if (editing || !node) return undefined;

    // Ranking is one long column that cannot fit, but its unplaced cards are the
    // size Tiers would make them. Full size there, they changed size and count
    // across with the view, which read as a bug (Caden, 2026-12-27).
    const { rows } = ranked ? setFormat(list, 'tiers') : list;
    const fit = () => {
      const lanes = [...node.querySelectorAll('[data-lane-cards]')];
      if (!lanes[0]?.clientWidth) return; // jsdom, which lays nothing out
      // The page is drawn larger on a big screen (index.css), and the text on a card
      // with it. So the fit is worked out at the ordinary size and scaled up last.
      const k = pageScale();
      const width = lanes[0].clientWidth / k - (ranked ? LETTER : 0);
      const side = window.innerWidth >= SIDE_FROM;
      // Not innerHeight: a phone's changes as its address bar slides away, and
      // the cards would change size under a scrolling thumb.
      const screen = root.clientHeight;
      const top = node.getBoundingClientRect().top + window.scrollY;
      const edges = ranked ? rows.length * ROW_EDGES : (node.offsetHeight - lanes.reduce((sum, l) => sum + l.offsetHeight, 0)) / k;
      const height = fitCard({
        room: (screen - top) / k - BELOW - edges - (side ? 0 : STRIP_CHROME),
        width,
        // A phone's rows fill after four cards, so there only the empty board
        // is made to fit, and it scrolls from then on.
        counts: rows.map((r) => (side ? r.cards.length : 0)),
        spare: side ? 0 : 1,
      });
      // Two lines of name, or one on a small card, which leaves the art more.
      const lines = height >= 92 ? 2 : 1;
      root.style.setProperty('--card-h', `${height * k}px`);
      root.style.setProperty('--card-w', `${cardWidth(height) * k}px`);
      root.style.setProperty('--card-art', `${(height - (lines === 2 ? 48 : 35)) * k}px`);
      root.style.setProperty('--card-lines', String(lines));
      // One line cut at a word is "The…" for half a list.
      root.style.setProperty('--card-break', lines === 1 ? 'break-all' : 'normal');
    };
    fit();
    // The page as well as the board: a heading that wraps pushes the rows down.
    const watch = window.ResizeObserver && new ResizeObserver(fit);
    watch?.observe(node);
    if (node.closest('.tier-page')) watch?.observe(node.closest('.tier-page').firstElementChild);
    window.addEventListener('resize', fit);
    return () => { watch?.disconnect(); window.removeEventListener('resize', fit); };
  }, [board, list, ranked, editing]);

  useLayoutEffect(() => () => {
    for (const name of VARS) document.documentElement.style.removeProperty(name);
  }, []);
}
