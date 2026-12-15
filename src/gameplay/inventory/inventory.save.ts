import { ITEMS, isItemId } from '../../data/items';
import { createInventory, type InventoryState, type ItemStack } from './inventory.state';

/** Saved form: one entry per slot, `null` for empty. */
export type InventorySave = ({ item: string; qty: number } | null)[];

export function serializeInventory(inv: InventoryState): InventorySave {
  return inv.slots.map((s) => (s ? { item: s.item, qty: s.qty } : null));
}

/** Rebuilds an inventory from saved data, dropping unknown items and fixing bad quantities. */
export function deserializeInventory(data: unknown, size?: number): InventoryState {
  const inv = createInventory(size);
  if (!Array.isArray(data)) return inv;
  data.slice(0, inv.slots.length).forEach((raw: unknown, i) => {
    if (!raw || typeof raw !== 'object') return;
    const { item, qty } = raw as { item?: unknown; qty?: unknown };
    if (!isItemId(item) || typeof qty !== 'number' || !Number.isFinite(qty)) return;
    const n = Math.min(Math.floor(qty), ITEMS[item].stack);
    if (n > 0) inv.slots[i] = { item, qty: n } satisfies ItemStack;
  });
  return inv;
}
