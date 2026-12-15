import { ITEMS, type ItemId } from '../../data/items';
import type { InventoryState } from './inventory.state';

/**
 * Inventory rules. Pure functions on `InventoryState` (mutated in place), no rendering.
 */

/** Adds up to `qty` items, topping up existing stacks first. Returns how many were added. */
export function addItem(inv: InventoryState, item: ItemId, qty: number): number {
  if (qty <= 0) return 0;
  const max = ITEMS[item].stack;
  let left = Math.floor(qty);
  for (const s of inv.slots) {
    if (left === 0) break;
    if (s && s.item === item && s.qty < max) {
      const n = Math.min(max - s.qty, left);
      s.qty += n;
      left -= n;
    }
  }
  for (let i = 0; i < inv.slots.length && left > 0; i++) {
    if (inv.slots[i]) continue;
    const n = Math.min(max, left);
    inv.slots[i] = { item, qty: n };
    left -= n;
  }
  return Math.floor(qty) - left;
}

/** How many of `item` could still be added. */
export function spaceFor(inv: InventoryState, item: ItemId): number {
  const max = ITEMS[item].stack;
  let n = 0;
  for (const s of inv.slots) n += s ? (s.item === item ? max - s.qty : 0) : max;
  return n;
}

export function countItem(inv: InventoryState, item: ItemId): number {
  let n = 0;
  for (const s of inv.slots) if (s?.item === item) n += s.qty;
  return n;
}

export const hasItem = (inv: InventoryState, item: ItemId, qty = 1): boolean =>
  countItem(inv, item) >= qty;

/** Removes `qty` items (from the last stacks first). Returns false, changing nothing, if short. */
export function removeItem(inv: InventoryState, item: ItemId, qty: number): boolean {
  if (qty <= 0) return true;
  if (countItem(inv, item) < qty) return false;
  let left = qty;
  for (let i = inv.slots.length - 1; i >= 0 && left > 0; i--) {
    const s = inv.slots[i];
    if (s?.item !== item) continue;
    const n = Math.min(s.qty, left);
    s.qty -= n;
    left -= n;
    if (s.qty === 0) inv.slots[i] = null;
  }
  return true;
}

/** Totals per item, in a stable order (resources first). */
export function totals(inv: InventoryState): Map<ItemId, number> {
  const out = new Map<ItemId, number>();
  for (const s of inv.slots) if (s) out.set(s.item, (out.get(s.item) ?? 0) + s.qty);
  return out;
}

/**
 * Moves the stack in slot `from` onto slot `to`: merges into a stack of the same item (as much
 * as fits), otherwise swaps the two slots. Returns true if anything changed.
 */
export function moveSlot(inv: InventoryState, from: number, to: number): boolean {
  const slots = inv.slots;
  if (from === to || from < 0 || to < 0 || from >= slots.length || to >= slots.length) return false;
  const a = slots[from];
  if (!a) return false;
  const b = slots[to];
  if (b && b.item === a.item) {
    const room = ITEMS[a.item].stack - b.qty;
    if (room <= 0) {
      slots[from] = b;
      slots[to] = a;
      return true;
    }
    const n = Math.min(room, a.qty);
    b.qty += n;
    a.qty -= n;
    if (a.qty <= 0) slots[from] = null;
    return true;
  }
  slots[from] = b ?? null;
  slots[to] = a;
  return true;
}
