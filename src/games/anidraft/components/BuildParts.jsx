import { Avatar } from '../../../shared/ui';
import { roleOf } from '../roles';

// A finished build, part by part: what was taken, and from whom. The ballot, the
// reveal and the final recap all show it, so a build reads the same in each.
// `inverse` is for the ballot's chosen card, which is ink with paper text.
export default function BuildParts({ roles, slots, id = undefined, inverse = false }) {
  const quiet = inverse ? '' : 'text-fg-helper';
  return (
    <span id={id} className="block w-full">
      {roles.map((roleId, i) => {
        const card = slots?.[i];
        return (
          // A theme's parts are distinct, and their place is their identity.
          <span key={roleId} className="flex items-center gap-2 py-1">
            <Avatar src={card?.imageUrl} alt="" size="sm" className="h-9! w-9! shrink-0" />
            <span className="min-w-0 flex-1 font-sans text-sm font-normal">
              <span className={`block text-xs font-bold ${quiet}`}>{roleOf(roleId).name}<span className="sr-only">: </span></span>
              <span className="block font-bold leading-tight [overflow-wrap:anywhere]">{card?.name ?? 'Nobody'}</span>
              {card?.why && <span className="block text-xs leading-snug [overflow-wrap:anywhere]">“{card.why}”</span>}
            </span>
          </span>
        );
      })}
    </span>
  );
}
