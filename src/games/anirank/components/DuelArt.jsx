// A card's picture in the guided ranking, or nothing: hand-made and older
// profiles have no pictures, so the name beside this always carries the card.
export default function DuelArt({ card, className = '' }) {
  if (!card?.imageUrl) return null;
  return <img src={card.imageUrl} alt="" className={`rounded-sm object-cover ${className}`} />;
}
