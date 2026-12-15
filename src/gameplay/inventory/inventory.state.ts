import type { ItemId } from '../../data/items';

export interface ItemStack {
  item: ItemId;
  qty: number;
}

/** Player inventory: a fixed number of slots, each empty or holding one stack. */
export interface InventoryState {
  readonly slots: (ItemStack | null)[];
}

export const INVENTORY_SLOTS = 24;

export function createInventory(size = INVENTORY_SLOTS): InventoryState {
  return { slots: Array.from({ length: size }, () => null) };
}
