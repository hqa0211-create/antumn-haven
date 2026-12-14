import { ITEMS } from '../../data/items';
import type { ItemStack } from '../../gameplay/inventory/inventory.state';
import { HOTBAR_SIZE } from '../../game/features/HotbarFeature';
import { ItemIcon } from '../components/ItemIcon';

export interface HotbarProps {
  readonly slots: readonly (ItemStack | null)[];
  readonly selected: number | null;
  readonly onSelect: (i: number) => void;
}

/**
 * The satchel's first row along the bottom: tap a tool to carry it (the action button then
 * prefers its job), tap again for automatic. Quantities show on stacks.
 */
export function Hotbar({ slots, selected, onSelect }: HotbarProps) {
  return (
    <div class="hotbar" role="toolbar" aria-label="Hotbar">
      {slots.slice(0, HOTBAR_SIZE).map((s, i) => (
        <button
          key={i}
          type="button"
          class={`hotbar__slot ${s ? '' : 'hotbar__slot--empty'} ${selected === i ? 'hotbar__slot--on' : ''}`}
          aria-label={s ? `${ITEMS[s.item].name}${s.qty > 1 ? ` × ${s.qty}` : ''}` : 'Empty slot'}
          aria-pressed={selected === i}
          onClick={() => onSelect(i)}
        >
          {s && <ItemIcon item={s.item} size={30} />}
          {s && s.qty > 1 && <span class="slot__qty">{s.qty}</span>}
          <span class="hotbar__key" aria-hidden="true">
            {i + 1}
          </span>
        </button>
      ))}
      <span class="hotbar__mode" aria-hidden="true">
        {selected === null ? 'Auto' : ''}
      </span>
    </div>
  );
}
