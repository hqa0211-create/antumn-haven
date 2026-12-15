import type { GameEvent } from '../../data/quests';
import { signal } from '@preact/signals';
import { type Scene, Vector3 } from 'three';
import type { PlayerController } from '../../actors/player/PlayerController';
import type { PlayerModel } from '../../actors/player/PlayerModel';
import type { AudioManager } from '../../audio/AudioManager';
import type { CameraRig } from '../../camera/CameraRig';
import { FISH, FISH_IDS, type FishId, type Rarity } from '../../data/fish';
import { deserializeFishing, serializeFishing } from '../../gameplay/fishing/fishing.save';
import type { JournalEntry } from '../../gameplay/fishing/fishing.state';
import type { Meter } from '../../gameplay/fishing/fishing.system';
import { FishingView, waterSurface } from '../../gameplay/fishing/fishing.view';
import {
  CAST_DURATION,
  CAST_RELEASE,
  type CatchResult,
  FishingController,
} from '../../gameplay/fishing/FishingController';
import { isFishable, waterAt } from '../../gameplay/fishing/waters';
import type { InventoryState } from '../../gameplay/inventory/inventory.state';
import type { WorldMaterials } from '../../render/materials';
import type { SaveData } from '../../save/schema';
import type { CollisionWorld } from '../../world/collision';
import type { Particles } from '../../world/effects/Particles';

/** What the fishing HUD shows. */
export type FishingStage = 'idle' | 'casting' | 'waiting' | 'bite' | 'reeling' | 'landing';

export interface FishActionInfo {
  readonly verb: string;
  readonly urgent: boolean;
}

/** The card shown after a catch. */
export interface CatchCard extends CatchResult {
  readonly id: number;
}

export interface FishingDeps {
  readonly scene: Scene;
  readonly materials: WorldMaterials;
  readonly player: PlayerController;
  readonly model: PlayerModel;
  readonly rig: CameraRig;
  readonly audio: AudioManager;
  readonly particles: Particles;
  readonly collision: CollisionWorld;
  readonly inventory: InventoryState;
  readonly save: SaveData | null;
  /** Raw terrain height (below the water level = water). */
  readonly terrainHeight: (x: number, z: number) => number;
  readonly say: (text: string) => void;
  readonly inventoryChanged: () => void;
  /** Reports what the player did (for quests and daily objectives). */
  readonly onEvent?: (e: GameEvent) => void;
}

const CATCH_SOUND: Record<Rarity, 'catch' | 'catchRare'> = {
  common: 'catch',
  uncommon: 'catch',
  rare: 'catchRare',
  legendary: 'catchRare',
};

/**
 * Fishing in the running game: the controller (rules), the line/bobber/ripple view, the rod
 * poses, sounds, splashes and the HUD signals (button verb, catch meter, catch card, journal).
 */
export class FishingFeature {
  readonly stage = signal<FishingStage>('idle');
  readonly action = signal<FishActionInfo | null>(null);
  readonly catchCard = signal<CatchCard | null>(null);
  readonly journal = signal<ReadonlyMap<FishId, JournalEntry>>(new Map());
  /** The rarity of the fish on the line (the meter glows rarer colours), once hooked. */
  readonly hooked = signal<Rarity | null>(null);

  readonly controller: FishingController;
  readonly view: FishingView;
  private readonly tip = new Vector3();
  private readonly playerPos = new Vector3();
  private cardId = 0;
  private cardTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly d: FishingDeps) {
    const state = deserializeFishing(d.save?.fishing ?? null);
    this.view = new FishingView(d.materials);
    d.scene.add(this.view.group);

    const splash = (x: number, z: number, n: number, big: boolean) => {
      const y = waterSurface(x, z);
      d.particles.emit('splash', x, y, z, n);
      this.view.ripple(x, z, big ? 1.3 : 0.7, big ? 1.3 : 0.9);
      d.audio.play(big ? 'splash' : 'plop', big ? 1 : 0.8);
    };

    this.controller = new FishingController(state, d.inventory, d.player, d.terrainHeight, {
      onCast: () => {
        d.model.playAction('cast', CAST_DURATION, CAST_RELEASE, 'fishingRod');
        d.audio.play('cast');
      },
      onLand: (t) => splash(t.x, t.z, 6, false),
      onNibble: (t) => {
        this.view.nibble();
        this.view.ripple(t.x, t.z, 0.35, 0.6);
        d.audio.play('nibble');
      },
      onBite: (t) => {
        splash(t.x, t.z, 10, true);
        d.audio.play('bite');
        d.rig.shake(0.08);
      },
      onMissedBite: () => d.say('Too slow… wait for the next bite'),
      onHook: (t, meter) => {
        d.model.playAction('hookset', 0.4, 0.15, 'fishingRod');
        splash(t.x, t.z, 8, false);
        this.hooked.value = FISH[meter.fish].rarity;
        if (this.hooked.value === 'rare' || this.hooked.value === 'legendary')
          d.say('Something big is on the line!');
      },
      onPull: (r, m) => {
        if (r === 'miss') {
          d.audio.play('reelMiss');
          d.rig.shake(0.06);
          return;
        }
        d.audio.play('reelHit', m.progress / m.pulls);
        if (r === 'perfect') d.audio.play('reelPerfect');
        const b = this.bobberPos();
        d.particles.emit('splash', b.x, b.y, b.z, r === 'perfect' ? 7 : 4);
        if (r === 'perfect') d.particles.emit('sparkle', b.x, b.y + 0.2, b.z, 5);
      },
      onEscape: (t, reason, fish) => {
        splash(t.x, t.z, 8, true);
        d.audio.play('escape');
        this.hooked.value = null;
        const name = this.journal.value.has(fish) ? `The ${FISH[fish].name.toLowerCase()}` : 'It';
        d.say(reason === 'strain' ? `The line slipped! ${name} got away` : `${name} got away…`);
      },
      onCatch: (t, result) => {
        splash(t.x, t.z, 14, true);
        d.model.playAction('hookset', 0.6, 0.2, 'fishingRod');
        d.audio.play(CATCH_SOUND[FISH[result.fish].rarity]);
        setTimeout(() => {
          const p = d.player;
          d.particles.emit('sparkle', p.x, p.y + 1.4, p.z, result.journal.isNew ? 14 : 6);
        }, 700);
        this.hooked.value = null;
        this.showCard(result);
        if (!result.kept) d.say('Your bag is full: you let it go');
        d.onEvent?.({ type: 'catch', item: result.fish });
        this.journal.value = new Map(this.controller.state.journal);
        d.inventoryChanged();
      },
      onReelIn: (_t, early) => {
        d.audio.play('reelIn');
        if (early) d.say('Only a nibble! Wait for the bobber to go under');
      },
      onDenied: (message) => {
        d.audio.play('deny');
        d.say(message);
      },
    });
    this.journal.value = new Map(state.journal);
  }

  get revision(): number {
    return this.controller.revision;
  }

  get active(): boolean {
    return this.controller.active;
  }

  get ready(): boolean {
    return this.controller.ready;
  }

  /** The catch meter while a fish is on (read every frame by the HUD). */
  get meter(): Meter | null {
    const p = this.controller.phase;
    return p.kind === 'reeling' ? p.meter : null;
  }

  press(): void {
    this.controller.press();
  }

  step(dt: number, steering: boolean): void {
    this.controller.step(dt, { steering, walking: this.d.player.moveTarget !== null });
  }

  /** Per display frame: rod pose, line and bobber, HUD signals. */
  update(dt: number): void {
    const c = this.controller;
    const d = this.d;
    const kind = c.phase.kind;
    // The rod comes out by the water, and stays out while the line is.
    if (kind === 'idle') d.model.setFishing(c.ready || c.autoCast ? 'carry' : null);
    else if (kind === 'reeling') {
      const m = c.phase.kind === 'reeling' ? c.phase.meter : null;
      d.model.setFishing('reel', m ? 0.45 + 0.35 * Math.sin(m.t * 5) + m.strain * 0.08 : 0.5);
    } else d.model.setFishing('hold', kind === 'bite' ? 1 : 0);

    // The camera eases in while a fish bites, fights and comes out of the water.
    d.rig.setCloseUp(kind === 'bite' || kind === 'reeling' || kind === 'landing');
    d.model.rodTipWorld(this.tip);
    const p = d.player;
    this.playerPos.set(p.x, p.y, p.z);
    this.view.update(dt, c.phase, this.tip, this.playerPos);

    const stage: FishingStage = kind === 'reelIn' ? 'idle' : kind;
    if (stage !== this.stage.value) this.stage.value = stage;
    const action: FishActionInfo | null =
      kind === 'idle'
        ? c.ready
          ? { verb: 'Cast', urgent: false }
          : null
        : kind === 'waiting'
          ? { verb: 'Reel in', urgent: false }
          : kind === 'bite'
            ? { verb: 'Hook!', urgent: true }
            : kind === 'reeling'
              ? { verb: 'Reel!', urgent: true }
              : null;
    const prev = this.action.value;
    if (prev?.verb !== action?.verb) this.action.value = action;
  }

  private bobberPos(): Vector3 {
    const p = this.controller.phase;
    if (p.kind === 'idle') return this.playerPos;
    return new Vector3(p.target.x, waterSurface(p.target.x, p.target.z), p.target.z);
  }

  /**
   * A tap on the water: cast there, walking to the shore first if needed. Returns true if the
   * tap was used (also when the water there has no fish; the player is told why).
   */
  handleWaterTap(x: number, z: number): boolean {
    const c = this.controller;
    if (c.active || !c.hasRod) return false;
    const w = waterAt(x, z, this.d.terrainHeight);
    if (!w) return false;
    if (!isFishable(w)) {
      this.d.say('No fish here. Try a river fishing spot: look for the ripples');
      return true;
    }
    const p = this.d.player;
    const dist = Math.hypot(x - p.x, z - p.z);
    if (dist <= 8) {
      p.cancelMoveTo();
      c.setAutoCast({ x, z });
      return true;
    }
    // Walk to the nearest dry ground on the way to the tapped water, then cast.
    const col = this.d.collision;
    const dx = (p.x - x) / dist;
    const dz = (p.z - z) / dist;
    for (let s = 1.5; s < Math.min(dist, 30); s += 0.4) {
      const sx = x + dx * s;
      const sz = z + dz * s;
      if (col.isWalkable(sx, sz) && !col.overlaps(sx, sz, 0.35)) {
        // Stand a step back from the edge.
        p.moveTo(sx + dx * 0.4, sz + dz * 0.4);
        c.setAutoCast({ x, z });
        return true;
      }
    }
    this.d.say('Too far to reach from here');
    return true;
  }

  private showCard(result: CatchResult): void {
    this.catchCard.value = { ...result, id: ++this.cardId };
    clearTimeout(this.cardTimer);
    this.cardTimer = setTimeout(() => (this.catchCard.value = null), 3600);
  }

  dismissCard(): void {
    clearTimeout(this.cardTimer);
    this.catchCard.value = null;
  }

  /** Species caught / total. */
  progress(): { caught: number; total: number } {
    return { caught: this.journal.value.size, total: FISH_IDS.length };
  }

  serialize(): Pick<SaveData, 'fishing'> {
    return { fishing: serializeFishing(this.controller.state) };
  }

  dispose(): void {
    clearTimeout(this.cardTimer);
    this.view.dispose();
  }
}
