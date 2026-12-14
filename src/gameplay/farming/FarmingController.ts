import { CROPS, WATERING_CAN_CAPACITY } from '../../data/crops';
import { type CropId, ITEMS, type ItemId, type ToolId } from '../../data/items';
import type { GatheringActor } from '../gathering/GatheringController';
import type { InventoryState } from '../inventory/inventory.state';
import { addItem, hasItem, removeItem, spaceFor } from '../inventory/inventory.system';
import type { FarmState } from './farming.state';
import {
  actionForTile,
  advance,
  type FarmAction,
  harvest,
  plant,
  refill,
  till,
  water,
} from './farming.system';
import { type Farmland, tileAt, tileCenter } from './farmland';

/**
 * Runs farming for the player: finds the plot in front of them, decides what the action button
 * does there (till → plant → water → harvest), plays the action out and applies it. Holding the
 * button keeps working the plot ahead, so walking along a row tills or waters the whole row.
 */

export type FarmActionKind = FarmAction | 'refill';

export const FARM_TIMING: Readonly<Record<FarmActionKind, { duration: number; impact: number }>> = {
  till: { duration: 0.56, impact: 0.32 },
  plant: { duration: 0.44, impact: 0.24 },
  water: { duration: 0.62, impact: 0.3 },
  harvest: { duration: 0.5, impact: 0.26 },
  refill: { duration: 0.8, impact: 0.45 },
};

export const FARM_TOOL: Readonly<Record<FarmActionKind, ToolId | null>> = {
  till: 'hoe',
  plant: null,
  water: 'wateringCan',
  harvest: null,
  refill: 'wateringCan',
};

export interface FarmTarget {
  readonly tile: number;
  readonly x: number;
  readonly z: number;
  /** What the main button would do, or null (e.g. watered and growing). */
  readonly action: FarmAction | null;
  /** Why the action can't happen right now (missing tool/seeds, empty can, full bag). */
  readonly blocked: string | null;
}

export interface FarmingEvents {
  readonly onAction?: (kind: FarmActionKind, tile: number | null) => void;
  readonly onImpact?: (
    kind: FarmActionKind,
    tile: number | null,
    detail: { crop?: CropId; drops?: readonly { item: ItemId; qty: number }[]; regrows?: boolean },
  ) => void;
  readonly onDenied?: (message: string) => void;
  /** Crops whose growth stage changed (for a little pop in the view). */
  readonly onGrow?: (tiles: readonly number[]) => void;
}

export interface FarmingInput {
  readonly held: boolean;
}

/** Distance from the player to a plot's centre from which it can be worked. */
const REACH = 1.35;

export class FarmingController {
  target: FarmTarget | null = null;
  selectedSeed: CropId;
  /** Near the well or open water, with the can not full. */
  canRefill = false;
  active: { kind: FarmActionKind; tile: number | null; t: number; hit: boolean } | null = null;
  /** A plot the player tapped: walk there and work it once. */
  autoTile: number | null = null;
  revision = 0;

  private queued: FarmActionKind | 'main' | null = null;
  private tickTimer = 0;
  private retarget = 0;
  private denyCooldown = 0;

  constructor(
    readonly land: Farmland,
    readonly state: FarmState,
    readonly inventory: InventoryState,
    private readonly actor: GatheringActor,
    private readonly nearWater: (x: number, z: number) => boolean,
    private readonly events: FarmingEvents = {},
    selectedSeed: CropId = 'carrot',
  ) {
    this.selectedSeed = selectedSeed;
  }

  get busy(): boolean {
    return this.active !== null;
  }

  /** The main button (contextual action, or refill when nothing else is in front). */
  press(): void {
    this.queued = 'main';
  }

  /**
   * The water button: water the plot ahead even if the main action would plant; by the water
   * (no plot ahead) it refills the can.
   */
  pressWater(): void {
    this.queued = 'water';
  }

  selectSeed(crop: CropId): void {
    this.selectedSeed = crop;
    this.retarget = 0;
    this.revision++;
  }

  hasSeed(crop: CropId = this.selectedSeed): boolean {
    return hasItem(this.inventory, CROPS[crop].seed);
  }

  /** The tile in front of the player (or the tapped one), or -1. */
  private frontTile(): number {
    if (this.autoTile !== null) return this.autoTile;
    const { x, z, yaw } = this.actor;
    const t = tileAt(this.land, x + Math.sin(yaw) * 0.8, z + Math.cos(yaw) * 0.8);
    if (t >= 0) return t;
    // Standing on the field facing out (e.g. along the fence): use the plot underfoot.
    return tileAt(this.land, x, z);
  }

  private describe(tile: number, now: number): FarmTarget {
    const c = tileCenter(this.land, tile);
    const action = actionForTile(this.state, tile, now, this.hasSeed());
    return {
      tile,
      x: c.x,
      z: c.z,
      action,
      blocked: action ? this.blockedReason(action, tile) : null,
    };
  }

  private blockedReason(action: FarmActionKind, tile: number | null): string | null {
    const tool = FARM_TOOL[action];
    if (tool && !hasItem(this.inventory, tool))
      return `You need ${tool === 'hoe' ? 'a hoe' : 'a watering can'}`;
    if (action === 'water' && this.state.water <= 0)
      return 'The watering can is empty. Refill it at the well, the lake or the river';
    if (action === 'plant' && !this.hasSeed())
      return `No ${ITEMS[CROPS[this.selectedSeed].seed].name}`;
    if (action === 'harvest' && tile !== null) {
      const crop = this.state.plots.get(tile)?.crop;
      if (crop && spaceFor(this.inventory, CROPS[crop.id].produce) === 0) return 'Your bag is full';
    }
    return null;
  }

  inReach(tile: number): boolean {
    const c = tileCenter(this.land, tile);
    return Math.hypot(c.x - this.actor.x, c.z - this.actor.z) <= REACH;
  }

  /** Where to stand to work `tile`, on the side facing (fromX, fromZ). */
  approachPoint(tile: number, fromX: number, fromZ: number): { x: number; z: number } {
    const c = tileCenter(this.land, tile);
    const dx = fromX - c.x;
    const dz = fromZ - c.z;
    // Step back along the dominant axis, so the player lines up with the row.
    return Math.abs(dx) > Math.abs(dz)
      ? { x: c.x + Math.sign(dx) * 0.95, z: c.z }
      : { x: c.x, z: c.z + Math.sign(dz || 1) * 0.95 };
  }

  setAutoTile(tile: number | null): void {
    this.autoTile = tile;
    this.retarget = 0;
  }

  step(dt: number, now: number, input: FarmingInput): void {
    this.denyCooldown = Math.max(0, this.denyCooldown - dt);

    // Growth.
    this.tickTimer += dt;
    if (this.tickTimer >= 0.5) {
      this.tickTimer = 0;
      const changed = advance(this.state, now);
      if (changed.length) {
        this.revision++;
        this.events.onGrow?.(changed);
      }
    }

    if (this.active) {
      const a = this.active;
      const timing = FARM_TIMING[a.kind];
      a.t += dt;
      if (a.tile !== null) {
        const c = tileCenter(this.land, a.tile);
        this.actor.faceToward(c.x, c.z);
      }
      if (!a.hit && a.t >= timing.impact) {
        a.hit = true;
        this.apply(a.kind, a.tile, now);
      }
      if (a.t < timing.duration) return;
      this.active = null;
    }

    this.retarget -= dt;
    if (this.retarget <= 0) {
      this.retarget = 0.1;
      const tile = this.frontTile();
      this.target = tile >= 0 ? this.describe(tile, now) : null;
      this.canRefill =
        this.state.water < WATERING_CAN_CAPACITY &&
        hasItem(this.inventory, 'wateringCan') &&
        this.nearWater(this.actor.x, this.actor.z);
    }

    // Tapped plot: act once when in reach.
    if (this.autoTile !== null && this.inReach(this.autoTile)) {
      const t = this.describe(this.autoTile, now);
      this.autoTile = null;
      this.retarget = 0;
      if (t.action) this.start(t.action, t.tile, t.blocked);
      return;
    }

    const q = this.queued;
    this.queued = null;
    if (q === 'water') {
      const t = this.target;
      if (t && this.state.plots.has(t.tile))
        this.start('water', t.tile, this.blockedReason('water', t.tile));
      else if (this.canRefill) this.start('refill', null, null);
      else this.deny('Face a tilled plot to water it');
      return;
    }
    if (q === 'main' || input.held) {
      const t = this.target;
      if (t?.action) this.start(t.action, t.tile, t.blocked);
      else if (this.canRefill) this.start('refill', null, null);
    }
  }

  private start(kind: FarmActionKind, tile: number | null, blocked: string | null): void {
    if (blocked) return this.deny(blocked);
    this.active = { kind, tile, t: 0, hit: false };
    if (tile !== null) {
      const c = tileCenter(this.land, tile);
      this.actor.faceToward(c.x, c.z);
    }
    this.events.onAction?.(kind, tile);
  }

  private deny(message: string): void {
    if (this.denyCooldown > 0) return;
    this.denyCooldown = 1.2;
    this.events.onDenied?.(message);
  }

  private apply(kind: FarmActionKind, tile: number | null, now: number): void {
    let ok = false;
    let detail: Parameters<NonNullable<FarmingEvents['onImpact']>>[2] = {};
    switch (kind) {
      case 'till':
        ok = tile !== null && till(this.state, tile, now);
        break;
      case 'plant': {
        const crop = this.selectedSeed;
        if (tile !== null && removeItem(this.inventory, CROPS[crop].seed, 1)) {
          ok = plant(this.state, tile, crop);
          if (!ok) addItem(this.inventory, CROPS[crop].seed, 1);
          detail = { crop };
        }
        break;
      }
      case 'water':
        ok = tile !== null && water(this.state, tile, now);
        break;
      case 'harvest': {
        const res = tile !== null ? harvest(this.state, tile, Math.floor(now * 1000)) : null;
        if (res) {
          ok = true;
          const drops: { item: ItemId; qty: number }[] = [];
          for (const d of res.drops) {
            const n = addItem(this.inventory, d.item, d.qty);
            if (n > 0) drops.push({ item: d.item, qty: n });
          }
          detail = { crop: res.crop, drops, regrows: res.regrows };
        }
        break;
      }
      case 'refill':
        ok = refill(this.state);
        break;
    }
    if (!ok) return;
    this.revision++;
    this.retarget = 0;
    this.events.onImpact?.(kind, tile, detail);
  }
}
