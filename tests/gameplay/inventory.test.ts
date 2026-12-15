import { describe, expect, it } from 'vitest';
import { deserializeInventory, serializeInventory } from '@/gameplay/inventory/inventory.save';
import { createInventory } from '@/gameplay/inventory/inventory.state';
import {
  addItem,
  countItem,
  removeItem,
  spaceFor,
  totals,
} from '@/gameplay/inventory/inventory.system';

describe('inventory', () => {
  it('stacks resources and spills into new slots', () => {
    const inv = createInventory(4);
    expect(addItem(inv, 'wood', 150)).toBe(150);
    expect(inv.slots[0]).toEqual({ item: 'wood', qty: 99 });
    expect(inv.slots[1]).toEqual({ item: 'wood', qty: 51 });
    expect(addItem(inv, 'wood', 10)).toBe(10);
    expect(inv.slots[1]!.qty).toBe(61);
  });

  it('tools do not stack', () => {
    const inv = createInventory(4);
    addItem(inv, 'axe', 2);
    expect(inv.slots.filter((s) => s?.item === 'axe')).toHaveLength(2);
  });

  it('reports what fits when full', () => {
    const inv = createInventory(2);
    addItem(inv, 'axe', 1);
    addItem(inv, 'stone', 95);
    expect(spaceFor(inv, 'stone')).toBe(4);
    expect(spaceFor(inv, 'wood')).toBe(0);
    expect(addItem(inv, 'stone', 10)).toBe(4);
    expect(countItem(inv, 'stone')).toBe(99);
  });

  it('removes only when there is enough', () => {
    const inv = createInventory(4);
    addItem(inv, 'berries', 5);
    expect(removeItem(inv, 'berries', 6)).toBe(false);
    expect(countItem(inv, 'berries')).toBe(5);
    expect(removeItem(inv, 'berries', 5)).toBe(true);
    expect(inv.slots[0]).toBeNull();
    expect(totals(inv).size).toBe(0);
  });

  it('round-trips through the save format and repairs bad data', () => {
    const inv = createInventory(6);
    addItem(inv, 'wood', 12);
    addItem(inv, 'pickaxe', 1);
    const back = deserializeInventory(JSON.parse(JSON.stringify(serializeInventory(inv))), 6);
    expect(back).toEqual(inv);
    const repaired = deserializeInventory(
      [{ item: 'gold', qty: 3 }, { item: 'wood', qty: 500 }, { item: 'stone', qty: -2 }, 'x'],
      6,
    );
    expect(repaired.slots[0]).toBeNull();
    expect(repaired.slots[1]).toEqual({ item: 'wood', qty: 99 });
    expect(repaired.slots[2]).toBeNull();
    expect(deserializeInventory('nope', 3).slots).toEqual([null, null, null]);
  });
});

describe('moving slots', () => {
  it('swaps different items and merges the same item', async () => {
    const { moveSlot } = await import('@/gameplay/inventory/inventory.system');
    const inv = createInventory(4);
    inv.slots[0] = { item: 'axe', qty: 1 };
    inv.slots[1] = { item: 'wood', qty: 90 };
    inv.slots[2] = { item: 'wood', qty: 20 };
    expect(moveSlot(inv, 0, 3)).toBe(true);
    expect(inv.slots[0]).toBeNull();
    expect(inv.slots[3]).toEqual({ item: 'axe', qty: 1 });
    expect(moveSlot(inv, 2, 1)).toBe(true);
    expect(inv.slots[1]).toEqual({ item: 'wood', qty: 99 });
    expect(inv.slots[2]).toEqual({ item: 'wood', qty: 11 });
    expect(moveSlot(inv, 1, 3)).toBe(true);
    expect(inv.slots[3]).toEqual({ item: 'wood', qty: 99 });
    expect(inv.slots[1]).toEqual({ item: 'axe', qty: 1 });
    expect(moveSlot(inv, 0, 1)).toBe(false);
  });
});
