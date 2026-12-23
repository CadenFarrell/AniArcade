import { Badge } from '../../../shared/ui';

// The clue on screen: a big paper panel, its category on an ink tab across the
// top-left edge and its stake stamped top-right in the score ink, the prompt in
// display type between them. Ink-ruled, not crimson, for Board's reason.
//
// A Name That Character clue carries a portrait from a player's own list
// (utils/portraits.js), drawn in colour above the prompt — greyscale is the
// hub's look, but hair and eye colour are half of recognising somebody. Its alt
// text must not name them, or a screen reader reads the answer out; it says
// what the picture is FOR instead. AniList's CDN, no referrer, like Portrait.
const LONG_PROMPT = 110;

export default function ClueCard({ clue, category, stakeLabel, className = '' }) {
  if (!clue) return null;
  return (
    <section className={`relative rounded-pop border border-ink bg-surface px-5 pt-9 pb-7 text-center shadow-pop sm:px-8 ${className}`}>
      {category && (
        <span
          className="absolute -top-px -left-px max-w-[70%] truncate rounded-tl-pop rounded-br-pop border border-ink bg-ink px-2.5 py-1
            font-display text-xs font-bold text-paper"
        >
          {category}
        </span>
      )}
      <Badge tone="amber" className="absolute top-2 right-2">{stakeLabel ?? clue.value}</Badge>
      {clue.image && (
        <img
          src={clue.image}
          alt="The character this clue asks about"
          referrerPolicy="no-referrer"
          decoding="async"
          className="mx-auto mb-4 aspect-[2/3] w-32 rounded-pop border border-ink bg-surface-2 object-cover object-[50%_15%] shadow-pop-sm sm:w-40"
        />
      )}
      {/* A Famous Lines prompt carries a whole quote and can run past 200
          characters; at the usual size that is ten lines on a phone and the
          options fall below the fold, so a long prompt steps down one size. */}
      <p
        className={`font-display font-bold leading-snug text-fg-strong
          ${(clue.prompt?.length ?? 0) > LONG_PROMPT ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'}`}
      >
        {clue.prompt}
      </p>
    </section>
  );
}
