import { useState } from 'preact/hooks';
import { type ItemCategory, ITEMS } from '../../data/items';
import { sellPrice } from '../../data/market';
import { HOTBAR_SIZE } from '../../game/features/HotbarFeature';
import type { ItemStack } from '../../gameplay/inventory/inventory.state';
import { ItemIcon } from '../components/ItemIcon';

export interface InventoryPanelProps {
  readonly slots: readonly (ItemStack | null)[];
  readonly onMove: (from: number, to: number) => void;
  readonly onClose: () => void;
}

type Filter = 'all' | 'tools' | 'materials' | 'farm' | 'fish' | 'animal';

const FILTERS: readonly { id: Filter; label: string; categories: readonly ItemCategory[] }[] = [
  { id: 'all', label: 'All', categories: [] },
  { id: 'tools', label: 'Tools', categories: ['tool'] },
  { id: 'materials', label: 'Materials', categories: ['resource', 'food'] },
  { id: 'farm', label: 'Crops & seeds', categories: ['crop', 'seed'] },
  { id: 'fish', label: 'Fish', categories: ['fish'] },
  { id: 'animal', label: 'Animal goods', categories: ['product'] },
];

const CATEGORY_NAMES: Record<ItemCategory, string> = {
  resource: 'Material',
  food: 'Food',
  tool: 'Tool',
  seed: 'Seeds',
  crop: 'Crop',
  fish: 'Fish',
  product: 'Animal product',
};

/**
 * The satchel: every slot, filtered by category. Tap an item to read about it; tap another slot
 * to move it there (the top row is the hotbar).
 */
export function InventoryPanel({ slots, onMove, onClose }: InventoryPanelProps) {
  const [selected, setSelected] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const sel = selected !== null ? slots[selected] : null;
  const cats = FILTERS.find((f) => f.id === filter)!.categories;
  const shown = (s: ItemStack | null) =>
    filter === 'all' || (s !== null && cats.includes(ITEMS[s.item].category));
  const tap = (i: number) => {
    const s = slots[i];
    if (selected === null) setSelected(s ? i : null);
    else if (selected === i) setSelected(null);
    else {
      onMove(selected, i);
      setSelected(null);
    }
  };
  const price = sel ? sellPrice(sel.item) : null;
  return (
    <div class="inventory-panel" role="dialog" aria-label="Inventory" data-allow-scroll>
      <header>
        <strong>Satchel</strong>
        <button type="button" class="btn btn--small" onClick={onClose}>
          Close
        </button>
      </header>
      <div class="tabs tabs--scroll" role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            class={`tab ${filter === f.id ? 'tab--on' : ''}`}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div class="inventory-grid">
        {slots.map((s, i) =>
          shown(s) ? (
            <button
              key={i}
              type="button"
              class={`slot ${s ? '' : 'slot--empty'} ${selected === i ? 'slot--selected' : ''} ${i < HOTBAR_SIZE ? 'slot--hotbar' : ''} ${selected !== null && selected !== i ? 'slot--target' : ''}`}
              aria-label={s ? `${ITEMS[s.item].name} × ${s.qty}` : 'Empty slot'}
              onClick={() => tap(i)}
            >
              {s && <ItemIcon item={s.item} size={34} />}
              {s && s.qty > 1 && <span class="slot__qty">{s.qty}</span>}
            </button>
          ) : null,
        )}
      </div>
      <p class="inventory-info">
        {sel ? (
          <>
            <b>{ITEMS[sel.item].name}</b>{' '}
            <span class="inventory-info__cat">{CATEGORY_NAMES[ITEMS[sel.item].category]}</span>{' '}
            {ITEMS[sel.item].description}
            {price !== null && <> Sells for {price} coins.</>} <i>Tap another slot to move it.</i>
          </>
        ) : (
          'Tap an item to see what it is, then another slot to move it. The top row is your hotbar.'
        )}
      </p>
    </div>
  );
}
