import type { GameEvent } from '../../data/quests';
import { signal } from '@preact/signals';
import type { Scene } from 'three';
import type { PlayerController } from '../../actors/player/PlayerController';
import type { PlayerAction, PlayerModel } from '../../actors/player/PlayerModel';
import type { AudioManager } from '../../audio/AudioManager';
import { CROPS, WATERING_CAN_CAPACITY } from '../../data/crops';
import { type CropId, type ItemId, ITEMS } from '../../data/items';
import { deserializeFarm, serializeFarm } from '../../gameplay/farming/farming.save';
import { createFarmState, type FarmState } from '../../gameplay/farming/farming.state';
import {
  createStarterFarm,
  cropStage,
  growthFraction,
  isMature,
  isMoist,
  secondsToHarvest,
} from '../../gameplay/farming/farming.system';
import { FarmingView } from '../../gameplay/farming/farming.view';
import {
  FARM_TIMING,
  FARM_TOOL,
  type FarmActionKind,
  FarmingController,
} from '../../gameplay/farming/FarmingController';
import {
  createFarmland,
  type Farmland,
  nearFarmland,
  tileAt,
  tileCenter,
} from '../../gameplay/farming/farmland';
import type { InventoryState } from '../../gameplay/inventory/inventory.state';
import { countItem } from '../../gameplay/inventory/inventory.system';
import type { WorldMaterials } from '../../render/materials';
import type { SaveData } from '../../save/schema';
import type { Particles } from '../../world/effects/Particles';
import { RAIN_BARREL, WATER_LEVEL, WELL } from '../../world/layout/valley';

/** What the plot in front of the player is doing (the HUD's plot chip). */
export interface PlotInfo {
  readonly tile: number;
  readonly crop: CropId | null;
  /** 'untilled' | 'tilled' | 'growing' | 'ready'. */
  readonly status: 'untilled' | 'tilled' | 'growing' | 'ready';
  readonly stage: number;
  /** 0–100. */
  readonly percent: number;
  readonly watered: boolean;
  /** Seconds of watered growth left until harvest. */
  readonly secondsLeft: number;
}

/** What the action button would do for farming right now. */
export interface FarmActionInfo {
  readonly kind: FarmActionKind;
  readonly verb: string;
  readonly icon: ItemId;
  readonly ready: boolean;
  readonly blocked: string | null;
}

export interface FarmingDeps {
  readonly scene: Scene;
  readonly materials: WorldMaterials;
  readonly player: PlayerController;
  readonly model: PlayerModel;
  readonly audio: AudioManager;
  readonly particles: Particles;
  readonly inventory: InventoryState;
  readonly save: SaveData | null;
  /** Walkable ground height (plots sit on it). */
  readonly groundHeight: (x: number, z: number) => number;
  /** Raw terrain height (below WATER_LEVEL = lake or river). */
  readonly terrainHeight: (x: number, z: number) => number;
  /** Shared feedback from the gathering feature (pickup labels, notices, inventory refresh). */
  readonly showPickups: (
    x: number,
    y: number,
    z: number,
    items: readonly { item: ItemId; qty: number }[],
  ) => void;
  readonly say: (text: string) => void;
  readonly inventoryChanged: () => void;
  /** Reports what the player did (for quests and daily objectives). */
  readonly onEvent?: (e: GameEvent) => void;
}

const VERB: Record<FarmActionKind, string> = {
  till: 'Till',
  plant: 'Plant',
  water: 'Water',
  harvest: 'Harvest',
  refill: 'Refill',
};

const ANIMATION: Record<FarmActionKind, PlayerAction> = {
  till: 'till',
  plant: 'gather',
  water: 'water',
  harvest: 'gather',
  refill: 'water',
};

/**
 * Farming in the running game: the farmland, the controller (rules), the 3D view, and their
 * sounds, particles and HUD signals. Shares the inventory and the particle pool with gathering.
 */
export class FarmingFeature {
  /** The player is on or by the farm (or by water with the can): show the farm toolbar. */
  readonly nearFarm = signal(false);
  /** On or right by the farmland (the seed bag is shown). */
  readonly onFarm = signal(false);
  readonly plot = signal<PlotInfo | null>(null);
  readonly action = signal<FarmActionInfo | null>(null);
  readonly selectedSeed = signal<CropId>('carrot');
  readonly water = signal(0);
  readonly canRefill = signal(false);

  readonly land: Farmland;
  readonly controller: FarmingController;
  readonly view: FarmingView;
  private lastPlotKey = '';
  private lastActionKey = '';

  constructor(private readonly d: FarmingDeps) {
    this.land = createFarmland();
    const now = d.save?.playTime ?? 0;
    let state: FarmState;
    if (d.save?.farm) {
      state = deserializeFarm(d.save.farm, this.land, now);
    } else {
      state = createFarmState(WATERING_CAN_CAPACITY, now);
      // A brand-new farm (new game, or an old save from before farming) starts with a row of ripe
      // wheat and a row of growing carrots by the gate, to show how it works.
      createStarterFarm(state, starterTiles(this.land), now);
    }
    const seed = d.save?.selectedSeed;
    const selected: CropId = seed && seed in CROPS ? (seed as CropId) : 'carrot';

    this.view = new FarmingView(this.land, d.materials, d.groundHeight);
    d.scene.add(this.view.group);

    this.controller = new FarmingController(
      this.land,
      state,
      d.inventory,
      d.player,
      (x, z) => this.nearWater(x, z),
      {
        onAction: (kind) => {
          const t = FARM_TIMING[kind];
          const tool = FARM_TOOL[kind];
          d.model.playAction(ANIMATION[kind], t.duration, t.impact, tool);
          if (kind === 'till') d.audio.play('swing', 0.7);
        },
        onImpact: (kind, tile, detail) => this.onImpact(kind, tile, detail),
        onDenied: (message) => {
          d.audio.play('deny');
          d.say(message);
        },
        onGrow: (tiles) => {
          this.view.pop(tiles);
          // A soft chime when something nearby ripens.
          for (const t of tiles) {
            const crop = state.plots.get(t)?.crop;
            if (!crop || !isMature(crop)) continue;
            const c = tileCenter(this.land, t);
            if (Math.hypot(c.x - d.player.x, c.z - d.player.z) < 10) {
              d.audio.play('grow');
              const top = this.view.plantTop(t, crop.id);
              d.particles.emit('sparkle', top.x, top.y, top.z, 6);
              break;
            }
          }
        },
      },
      selected,
    );
    this.selectedSeed.value = selected;
    this.water.value = state.water;
  }

  get revision(): number {
    return this.controller.revision;
  }

  get state(): FarmState {
    return this.controller.state;
  }

  /** True if the action button should do farming (a plot in front, or the can can be refilled). */
  get engaged(): boolean {
    const c = this.controller;
    return c.busy || c.target !== null || c.canRefill || c.autoTile !== null;
  }

  private nearWater(x: number, z: number): boolean {
    if (Math.hypot(x - WELL.x, z - WELL.z) < 2.4) return true;
    if (Math.hypot(x - RAIN_BARREL.x, z - RAIN_BARREL.z) < 1.6) return true;
    // The lake or the river within a couple of metres.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      if (this.d.terrainHeight(x + Math.sin(a) * 2, z + Math.cos(a) * 2) < WATER_LEVEL - 0.1)
        return true;
    }
    return false;
  }

  step(dt: number, now: number, held: boolean): void {
    const c = this.controller;
    // A tapped plot the player could not reach: give up.
    if (c.autoTile !== null && !c.busy && !this.d.player.moveTarget && !c.inReach(c.autoTile))
      c.setAutoTile(null);
    c.step(dt, now, { held });
  }

  /** Per display frame: the view, the marker and the HUD signals. */
  update(dt: number, now: number): void {
    const c = this.controller;
    const p = this.d.player;
    this.view.update(dt, c.state, now);

    const t = c.target;
    const marked = c.autoTile ?? (t && (t.action || c.state.plots.has(t.tile)) ? t.tile : null);
    this.view.highlight(c.busy ? null : marked, !t?.blocked);

    const onFarm = nearFarmland(this.land, p.x, p.z, 3);
    // Show the farm buttons on the farm, and the water button by a refill spot.
    this.nearFarm.value = onFarm || c.canRefill;
    this.onFarm.value = onFarm;
    this.canRefill.value = c.canRefill;
    if (this.water.value !== c.state.water) this.water.value = c.state.water;

    // Plot chip.
    const info = t ? this.plotInfo(t.tile, now) : null;
    const plotKey = info ? JSON.stringify(info) : '';
    if (plotKey !== this.lastPlotKey) {
      this.lastPlotKey = plotKey;
      this.plot.value = info;
    }

    // Action button.
    let act: FarmActionInfo | null = null;
    if (t?.action) {
      act = {
        kind: t.action,
        verb: VERB[t.action],
        icon: this.iconFor(t.action, t.tile),
        ready: !t.blocked,
        blocked: t.blocked,
      };
    } else if (c.canRefill) {
      act = { kind: 'refill', verb: VERB.refill, icon: 'wateringCan', ready: true, blocked: null };
    }
    const actKey = act ? `${act.kind}:${act.icon}:${act.ready}` : '';
    if (actKey !== this.lastActionKey) {
      this.lastActionKey = actKey;
      this.action.value = act;
    }
  }

  private iconFor(kind: FarmActionKind, tile: number): ItemId {
    switch (kind) {
      case 'till':
        return 'hoe';
      case 'water':
      case 'refill':
        return 'wateringCan';
      case 'plant':
        return CROPS[this.controller.selectedSeed].seed;
      case 'harvest':
        return this.controller.state.plots.get(tile)?.crop?.id ?? 'wheat';
    }
  }

  private plotInfo(tile: number, now: number): PlotInfo {
    const plot = this.controller.state.plots.get(tile);
    if (!plot)
      return {
        tile,
        crop: null,
        status: 'untilled',
        stage: 0,
        percent: 0,
        watered: false,
        secondsLeft: 0,
      };
    const watered = isMoist(plot, now);
    if (!plot.crop)
      return { tile, crop: null, status: 'tilled', stage: 0, percent: 0, watered, secondsLeft: 0 };
    const crop = plot.crop;
    const ready = isMature(crop);
    return {
      tile,
      crop: crop.id,
      status: ready ? 'ready' : 'growing',
      stage: cropStage(crop),
      percent: Math.floor(growthFraction(crop) * 100),
      watered,
      // Rounded to 5 s so the chip doesn't re-render every frame.
      secondsLeft: Math.ceil(secondsToHarvest(crop) / 5) * 5,
    };
  }

  private onImpact(
    kind: FarmActionKind,
    tile: number | null,
    detail: { crop?: CropId; drops?: readonly { item: ItemId; qty: number }[]; regrows?: boolean },
  ): void {
    const d = this.d;
    const p = d.player;
    if (tile !== null) this.view.pop([tile]);
    else this.view.markDirty();
    const c = tile !== null ? tileCenter(this.land, tile) : { x: p.x, z: p.z };
    const y = d.groundHeight(c.x, c.z);
    const dir = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
    switch (kind) {
      case 'till':
        d.audio.play('till');
        d.particles.emit('soil', c.x, y + 0.1, c.z, 10, dir);
        break;
      case 'plant':
        d.audio.play('plant');
        d.particles.emit('seeds', c.x, y + 0.25, c.z, 6);
        d.inventoryChanged();
        if (detail.crop) d.onEvent?.({ type: 'plant', item: detail.crop });
        break;
      case 'water':
        d.audio.play('water');
        d.particles.emit('water', c.x, y + 0.5, c.z, 12);
        d.onEvent?.({ type: 'water' });
        break;
      case 'refill':
        d.audio.play('refill');
        d.particles.emit('water', p.x + dir.x * 0.6, y + 0.6, p.z + dir.z * 0.6, 10);
        d.say(`Watering can filled (${this.controller.state.water}/${WATERING_CAN_CAPACITY})`);
        break;
      case 'harvest': {
        d.audio.play('harvest');
        const top = tile !== null ? this.view.plantTop(tile, detail.crop ?? null) : null;
        if (top) {
          d.particles.emit('leaves', top.x, top.y, top.z, 6);
          d.particles.emit('sparkle', top.x, top.y + 0.2, top.z, 5);
        }
        if (detail.drops?.length) {
          setTimeout(() => d.audio.play('pickup'), 150);
          d.showPickups(c.x, y + 1, c.z, detail.drops);
          for (const it of detail.drops)
            d.onEvent?.({ type: 'harvest', item: it.item, qty: it.qty });
        } else d.say('Your bag is full');
        d.inventoryChanged();
        break;
      }
    }
    this.water.value = this.controller.state.water;
  }

  /** Taps on the field: walk to the plot and work it once. Returns true if used. */
  handleTap(x: number, z: number): boolean {
    const tile = tileAt(this.land, x, z);
    if (tile < 0) return false;
    const c = this.controller;
    const p = this.d.player;
    c.setAutoTile(tile);
    if (!c.inReach(tile)) {
      const a = c.approachPoint(tile, p.x, p.z);
      p.moveTo(a.x, a.z);
    } else p.cancelMoveTo();
    return true;
  }

  press(): void {
    this.controller.press();
  }

  pressWater(): void {
    this.controller.pressWater();
  }

  selectSeed(crop: CropId): void {
    this.controller.selectSeed(crop);
    this.selectedSeed.value = crop;
  }

  /** Seeds in the bag, per crop (for the seed picker). */
  seedCounts(): Record<CropId, number> {
    const out = {} as Record<CropId, number>;
    for (const id of Object.keys(CROPS) as CropId[])
      out[id] = countItem(this.d.inventory, CROPS[id].seed);
    return out;
  }

  serialize(): Pick<SaveData, 'farm' | 'selectedSeed'> {
    return {
      farm: serializeFarm(this.controller.state),
      selectedSeed: this.controller.selectedSeed,
    };
  }

  static seedName(crop: CropId): string {
    return ITEMS[CROPS[crop].seed].name;
  }

  dispose(): void {
    this.view.dispose();
  }
}

/** Starter rows near the gate: ripe wheat on the north side, growing carrots on the south. */
function starterTiles(land: Farmland): number[][] {
  const row = (r: number) =>
    [1, 2, 3, 4, 5].map((c) => c + r * land.cols).filter((t) => land.usable.has(t));
  return [row(2), row(land.rows - 3)];
}
