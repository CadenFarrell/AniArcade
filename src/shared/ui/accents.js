// A game descriptor's `accent` as its solid fill class. Literal strings, because
// Tailwind only generates the classes it can read in source. Shared by the hub
// tile's title bar and the game's cover page (ModePicker), which are meant to
// read as the same object: the tile you tapped, opened. The menus' backdrop
// carries the same ink through `accentVar` below.
export const ACCENT_BG = {
  pink: 'bg-pop-pink',
  purple: 'bg-pop-purple',
  lime: 'bg-pop-lime',
  amber: 'bg-pop-amber',
  blue: 'bg-pop-blue',
  teal: 'bg-pop-teal',
  red: 'bg-pop-red',
  plum: 'bg-pop-plum',
  slate: 'bg-pop-slate',
  moss: 'bg-pop-moss',
  umber: 'bg-pop-umber',
  violet: 'bg-pop-violet',
  magenta: 'bg-pop-magenta',
  cyan: 'bg-pop-cyan',
  rust: 'bg-pop-rust',
  mauve: 'bg-pop-mauve',
  pine: 'bg-pop-pine',
};

export const accentBg = (accent) => ACCENT_BG[accent] ?? ACCENT_BG.pink;

// The same ink as a CSS value, for a texture that takes its colour from a custom
// property (`--lines`, `--tone`, `--slash`) — Backdrop's cover variant. An unknown accent falls
// back to pink instead of producing `var(--color-pop-undefined)`, which paints nothing. The
// variable is in the stylesheet because the class above uses it.
export const accentVar = (accent) => `var(--color-pop-${ACCENT_BG[accent] ? accent : 'pink'})`;

// The same accent lit up, which is its `text-pop-*` value (index.css: each accent is two values
// under one name). Worked out from the name above, not a second list, because this file is in the
// hub's startup bundle.
export const accentGlow = (accent) => accentVar(accent).replace('--color', '--text-color');

// What a neon sign in a game's colour is drawn from (GameSign.css).
export const signStyle = (accent) => ({ '--sign': accentGlow(accent), '--sign-ink': accentVar(accent) });
