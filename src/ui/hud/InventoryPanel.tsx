import { useState } from 'preact/hooks';
import { ITEMS } from '../../data/items';
import type { ItemStack } from '../../gameplay/inventory/inventory.state';
import { ItemIcon } from '../components/ItemIcon';

export interface InventoryPanelProps {
  readonly slots: readonly (ItemStack | null)[];
  readonly onClose: () => void;
}

/** The bag: a grid of slots; tap one to read about the item. */
export function InventoryPanel({ slots, onClose }: InventoryPanelProps) {
  const [selected, setSelected] = useState<number | null>(null);
  const sel = selected !== null ? slots[selected] : null;
  return (
    <div class="inventory-panel" role="dialog" aria-label="Inventory" data-allow-scroll>
      <header>
        <strong>Satchel</strong>
        <button type="button" class="btn btn--small" onClick={onClose}>
          Close
        </button>
      </header>
      <div class="inventory-grid">
        {slots.map((s, i) => (
          <button
            key={i}
            type="button"
            class={`slot ${s ? '' : 'slot--empty'} ${selected === i ? 'slot--selected' : ''}`}
            aria-label={s ? `${ITEMS[s.item].name} × ${s.qty}` : 'Empty slot'}
            onClick={() => setSelected(s ? i : null)}
          >
            {s && <ItemIcon item={s.item} size={34} />}
            {s && s.qty > 1 && <span class="slot__qty">{s.qty}</span>}
          </button>
        ))}
      </div>
      <p class="inventory-info">
        {sel ? (
          <>
            <b>{ITEMS[sel.item].name}</b> {ITEMS[sel.item].description}
          </>
        ) : (
          'Tap an item to see what it is.'
        )}
      </p>
    </div>
  );
}
