import type { ItemId } from '../../data/items';
import type { ItemStack } from '../../gameplay/inventory/inventory.state';
import { ItemIcon } from '../components/ItemIcon';

const SHOWN: readonly ItemId[] = ['wood', 'stone', 'branch', 'berries'];

/** Gathered resources at a glance (tap to open the satchel). */
export function ResourceStrip({
  slots,
  onOpen,
}: {
  slots: readonly (ItemStack | null)[];
  onOpen: () => void;
}) {
  const count = (id: ItemId) => slots.reduce((n, s) => n + (s?.item === id ? s.qty : 0), 0);
  return (
    <button type="button" class="resources" aria-label="Open satchel" onClick={onOpen}>
      {SHOWN.map((id) => {
        const n = count(id);
        return (
          <span key={id} class={`resources__item ${n ? '' : 'resources__item--zero'}`}>
            <ItemIcon item={id} size={24} />
            <span class="resources__count">{n}</span>
          </span>
        );
      })}
    </button>
  );
}
