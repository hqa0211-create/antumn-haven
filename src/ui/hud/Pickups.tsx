import { ITEMS } from '../../data/items';
import type { Notice, Pickup } from '../../game/features/GatheringFeature';
import { ItemIcon } from '../components/ItemIcon';

/** "+3 Wood" labels rising from where things were collected, and short notices. */
export function Pickups({
  pickups,
  notice,
}: {
  pickups: readonly Pickup[];
  notice: Notice | null;
}) {
  return (
    <>
      {pickups.map((p) => (
        <div key={p.id} class="pickup" style={{ left: `${p.x}px`, top: `${p.y}px` }}>
          <ItemIcon item={p.item} size={26} />
          <span>
            +{p.qty} {ITEMS[p.item].name}
          </span>
        </div>
      ))}
      {notice && (
        <div key={notice.id} class="notice" role="status">
          {notice.text}
        </div>
      )}
    </>
  );
}
