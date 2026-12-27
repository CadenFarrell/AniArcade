import CardFace from './CardFace';

/** The actor's offer: each card a button named "Act out <name>". */
export default function ChoosePanel({ choices, onChoose }) {
  if (!choices.length) return <p className="text-center text-fg-body">Dealing your cards…</p>;
  return (
    <div className="grid gap-3">
      {choices.map((c) => (
        <button
          key={c.key}
          type="button"
          aria-label={`Act out ${c.name}`}
          onClick={() => onChoose(c.key)}
          className="btn-pop focus-pop block w-full overflow-hidden border-ink bg-surface p-0! text-left text-fg-strong"
        >
          <CardFace card={c} />
        </button>
      ))}
    </div>
  );
}
