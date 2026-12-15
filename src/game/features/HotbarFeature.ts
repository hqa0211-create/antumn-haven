import { signal } from '@preact/signals';
import type { HeldTool, PlayerModel } from '../../actors/player/PlayerModel';
import type { AudioManager } from '../../audio/AudioManager';
import { isCropId } from '../../data/crops';
import { type CropId, type ItemId, ITEMS } from '../../data/items';
import type { InventoryState } from '../../gameplay/inventory/inventory.state';
import { moveSlot } from '../../gameplay/inventory/inventory.system';
import type { SaveData } from '../../save/schema';

/** The hotbar shows the satchel's first slots. */
export const HOTBAR_SIZE = 8;

const HELD: Partial<Record<ItemId, HeldTool>> = {
  axe: 'axe',
  pickaxe: 'pickaxe',
  hoe: 'hoe',
  wateringCan: 'wateringCan',
  fishingRod: 'fishingRod',
};

/** What the action button prefers with the selected item in hand. */
export type HotbarPreference = 'gather' | 'farm' | 'fish' | 'animal' | null;

export interface HotbarDeps {
  readonly inventory: InventoryState;
  readonly model: PlayerModel;
  readonly audio: AudioManager;
  readonly save: SaveData | null;
  readonly selectSeed: (crop: CropId) => void;
  readonly openBuild: () => void;
  readonly inventoryChanged: () => void;
}

/**
 * Tool selection: the hotbar along the bottom of the screen mirrors the satchel's first row.
 * Tapping a tool carries it and makes the action button prefer its job (the axe chops before
 * anything else, the rod casts, seeds plant that crop); tapping it again goes back to automatic.
 */
export class HotbarFeature {
  /** Selected hotbar slot, or null for automatic (the action fits whatever is ahead). */
  readonly selected = signal<number | null>(null);
  private changes = 0;

  constructor(private readonly d: HotbarDeps) {
    const saved = d.save?.selectedSlot;
    if (typeof saved === 'number' && saved >= 0 && saved < HOTBAR_SIZE) this.selected.value = saved;
    this.apply();
  }

  get revision(): number {
    return this.changes;
  }

  /** The item in the selected slot (null if nothing is selected or the slot is empty). */
  get item(): ItemId | null {
    const i = this.selected.value;
    return i === null ? null : (this.d.inventory.slots[i]?.item ?? null);
  }

  select(i: number): void {
    if (i < 0 || i >= HOTBAR_SIZE) return;
    const item = this.d.inventory.slots[i]?.item ?? null;
    // The hammer opens the build menu rather than being held.
    if (item === 'hammer') {
      this.d.openBuild();
      return;
    }
    const next = this.selected.value === i || !item ? null : i;
    this.selected.value = next;
    this.changes++;
    this.d.audio.play('select', 0.5);
    this.apply();
  }

  /** Rearranges the satchel (moving things into or out of the hotbar). */
  move(from: number, to: number): void {
    if (!moveSlot(this.d.inventory, from, to)) return;
    const sel = this.selected.value;
    if (sel === from) this.selected.value = to < HOTBAR_SIZE ? to : null;
    else if (sel === to) this.selected.value = from < HOTBAR_SIZE ? from : null;
    this.changes++;
    this.d.audio.play('select', 0.4);
    this.d.inventoryChanged();
    this.apply();
  }

  /** The bag changed: a used-up slot drops the selection. */
  inventoryUpdated(): void {
    if (this.selected.value !== null && !this.item) {
      this.selected.value = null;
      this.changes++;
    }
    this.apply();
  }

  private apply(): void {
    const item = this.item;
    this.d.model.setHeld(item ? (HELD[item] ?? null) : null);
    if (item && ITEMS[item].category === 'seed') {
      const crop = item.replace(/Seeds$/, '');
      if (isCropId(crop)) this.d.selectSeed(crop);
    }
  }

  preference(): HotbarPreference {
    const item = this.item;
    if (!item) return null;
    switch (item) {
      case 'axe':
      case 'pickaxe':
        return 'gather';
      case 'hoe':
      case 'wateringCan':
        return 'farm';
      case 'fishingRod':
        return 'fish';
      case 'wheat':
        return 'animal';
    }
    return ITEMS[item].category === 'seed' ? 'farm' : null;
  }

  serialize(): { selectedSlot: number | null } {
    return { selectedSlot: this.selected.value };
  }
}
