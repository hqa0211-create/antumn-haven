import type { GameEvent } from '../../data/quests';
import { signal } from '@preact/signals';
import { type Raycaster, type Scene, Vector3 } from 'three';
import type { PlayerController } from '../../actors/player/PlayerController';
import type { PlayerModel } from '../../actors/player/PlayerModel';
import type { AudioManager } from '../../audio/AudioManager';
import type { CameraRig } from '../../camera/CameraRig';
import { type BuildableId, BUILDABLES, type Cost, type SnapMode } from '../../data/buildings';
import { deserializeBuilding, serializeBuilding } from '../../gameplay/building/building.save';
import type { PlacedStructure } from '../../gameplay/building/building.state';
import {
  footprintContains,
  footprintOf,
  grow,
  isChestEmpty,
  missingCost,
  transferAll,
  transferSlot,
} from '../../gameplay/building/building.system';
import { BuildingView } from '../../gameplay/building/building.view';
import { BuildingController, type BuildMode } from '../../gameplay/building/BuildingController';
import type { InventoryState, ItemStack } from '../../gameplay/inventory/inventory.state';
import type { WorldMaterials } from '../../render/materials';
import type { SaveData } from '../../save/schema';
import type { Collider, CollisionWorld } from '../../world/collision';
import type { LightSource } from '../../world/effects/LanternLights';
import type { Particles } from '../../world/effects/Particles';
import { BUILD_ZONES, type BuildZone } from '../../world/layout/valley';

/** What the build HUD shows. */
export type BuildHud =
  | { readonly kind: 'off' }
  | { readonly kind: 'browse' }
  | {
      readonly kind: 'placing';
      readonly type: BuildableId;
      readonly valid: boolean;
      readonly message: string;
      readonly zone: string | null;
      readonly moving: boolean;
      readonly missing: readonly Cost[];
    }
  | {
      readonly kind: 'selected';
      readonly id: number;
      readonly type: BuildableId;
      readonly isChest: boolean;
      readonly chestEmpty: boolean;
    };

/** An open storage chest (the chest panel). */
export interface ChestView {
  readonly id: number;
  readonly chest: readonly (ItemStack | null)[];
  readonly bag: readonly (ItemStack | null)[];
}

export interface BuildingDeps {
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
  /** Raw terrain height. */
  readonly terrainHeight: (x: number, z: number) => number;
  readonly say: (text: string) => void;
  readonly inventoryChanged: () => void;
  /** Reports what the player did (for quests and daily objectives). */
  readonly onEvent?: (e: GameEvent) => void;
}

/** Metres per second the placement cursor moves at full stick. */
const CURSOR_SPEED = 7;
/** How close the player must be to open a chest. */
const CHEST_REACH = 1.7;

/**
 * Wires building together: the controller (rules), the view (3D), the collision world (built
 * things are solid), the player (hammering, being nudged out of the way), sound and particles,
 * and signals for the HUD (build mode, the chest panel). Also owns storage chests outside build
 * mode: the action button opens the chest in front of the player.
 */
export class BuildingFeature {
  readonly hud = signal<BuildHud>({ kind: 'off' });
  readonly snap = signal<SnapMode>('1');
  readonly chest = signal<ChestView | null>(null);
  /** A chest within reach in front of the player (outside build mode). */
  readonly chestAhead = signal<number | null>(null);
  readonly controller: BuildingController;
  private readonly view: BuildingView;
  private readonly tags = new Map<number, object>();
  /** The collision world's colliders that belong to structures. */
  private readonly own = new Set<Collider>();
  private readonly ownBy = new Map<number, Collider>();
  private uiSeen = -1;
  /** A structure hidden while it's being moved. */
  private hiddenId: number | null = null;
  /** A chest the player tapped: walk there and open it. */
  private autoChest: number | null = null;
  private chestRevision = 0;
  private drag: { dx: number; dz: number } | null = null;
  private readonly tmp = new Vector3();

  constructor(private readonly d: BuildingDeps) {
    const state = deserializeBuilding(d.save?.buildings ?? null);
    this.view = new BuildingView(d.materials, d.terrainHeight);
    d.scene.add(this.view.group);

    this.controller = new BuildingController(
      state,
      d.inventory,
      {
        terrainHeight: d.terrainHeight,
        // Structures check each other by footprint (fences meet at corners): skip their colliders.
        colliders: (x, z, r) => d.collision.query(x, z, r).filter((c) => !this.own.has(c)),
      },
      {
        add: (s) => this.addCollider(s),
        remove: (s) => {
          const tag = this.tags.get(s.id);
          if (tag) d.collision.remove(tag);
          this.tags.delete(s.id);
          const own = this.ownBy.get(s.id);
          if (own) this.own.delete(own);
          this.ownBy.delete(s.id);
        },
        setEnabled: (s, on) => {
          const tag = this.tags.get(s.id);
          if (tag) d.collision.setEnabled(tag, on);
        },
      },
      {
        onPlaced: (s, moved) => this.onPlaced(s, moved),
        onRemoved: (s, lost) => this.onRemoved(s, lost),
        onRotated: (s) => {
          this.view.refresh(s, true);
          d.audio.play('rotate');
          this.dust(s, 4);
        },
        onDenied: (message) => {
          d.audio.play('deny');
          d.say(message);
        },
        onModeChange: (mode) => this.onModeChange(mode),
      },
    );
    for (const s of state.structures.values()) this.view.add(s, false);
    this.snap.value = state.snap;
  }

  private addCollider(s: PlacedStructure): void {
    const def = BUILDABLES[s.type];
    const c = def.collider;
    if (c.kind === 'none') return;
    const tag = {};
    this.tags.set(s.id, tag);
    const added =
      c.kind === 'circle'
        ? this.d.collision.addCircle(s.x, s.z, c.r, tag)
        : this.d.collision.addBox(s.x, s.z, def.w / 2 - c.inset, def.d / 2 - c.inset, s.rot, tag);
    this.own.add(added);
    this.ownBy.set(s.id, added);
  }

  get revision(): number {
    return this.controller.revision + this.chestRevision;
  }

  /** Built lamps, lanterns and lit windows: where they cast light at night. */
  lightSources(): LightSource[] {
    const out: LightSource[] = [];
    const at = (
      s: PlacedStructure,
      lx: number,
      ly: number,
      lz: number,
      strength: number,
      range: number,
    ) => {
      const c = Math.cos(s.rot);
      const sn = Math.sin(s.rot);
      const x = s.x + c * lx + sn * lz;
      const z = s.z - sn * lx + c * lz;
      out.push({ x, y: this.d.terrainHeight(s.x, s.z) + ly, z, strength, range });
    };
    for (const s of this.controller.state.structures.values()) {
      if (s.type === 'lampPost') at(s, 0.44, 1.68, 0, 1.1, 10);
      else if (s.type === 'pumpkinLantern') at(s, 0, 0.4, 0.2, 0.55, 6);
      else if (s.type === 'woodenHouse') at(s, 0, 2.2, BUILDABLES.woodenHouse.d / 2 + 0.7, 0.9, 9);
      else if (s.type === 'chickenCoop') at(s, 0, 1.5, BUILDABLES.chickenCoop.d / 2 + 0.4, 0.45, 6);
    }
    return out;
  }

  /** The chicken coops the player has built (the animals feature houses hens in them). */
  coops(): { id: number; x: number; z: number; rot: number }[] {
    const out = [];
    for (const s of this.controller.state.structures.values())
      if (s.type === 'chickenCoop') out.push({ id: s.id, x: s.x, z: s.z, rot: s.rot });
    return out;
  }

  get active(): boolean {
    return this.controller.active;
  }

  get placing(): boolean {
    return this.controller.placing !== null;
  }

  /** True while a finger drags the preview (the camera holds still meanwhile). */
  get dragging(): boolean {
    return this.drag !== null;
  }

  /** Where the camera should look while placing (the cursor), else null. */
  get cursor(): { x: number; z: number } | null {
    const p = this.controller.placing;
    return p ? { x: p.x, z: p.z } : null;
  }

  // ---------------------------------------------------------------- HUD actions

  /** The hammer button: open or close build mode. */
  toggle(): void {
    if (this.controller.active) {
      this.controller.close();
      this.d.audio.play('close');
    } else if (this.controller.open()) {
      this.closeChest();
      this.autoChest = null;
      this.d.audio.play('open');
    }
  }

  /** Can the player pay for `type` right now? */
  missing(type: BuildableId): Cost[] {
    return missingCost(this.d.inventory, BUILDABLES[type]);
  }

  count(type: BuildableId): number {
    let n = 0;
    for (const s of this.controller.state.structures.values()) if (s.type === type) n++;
    return n;
  }

  /** Picks a piece from the build menu: the preview appears in front of the player. */
  choose(type: BuildableId): void {
    const start = this.startPoint(type);
    this.controller.choose(type, start.x, start.z);
    this.d.audio.play('select');
  }

  rotate(dir: number): void {
    this.controller.rotate(dir);
    if (this.controller.placing) this.d.audio.play('rotate');
  }

  cycleSnap(): void {
    this.snap.value = this.controller.cycleSnap();
    this.d.audio.play('select');
  }

  confirm(): void {
    this.controller.confirm();
  }

  cancel(): void {
    this.controller.cancel();
    this.d.audio.play('close');
  }

  startMove(): void {
    const s = this.controller.selected;
    if (s) this.controller.startMove(s.id);
  }

  removeSelected(): void {
    const s = this.controller.selected;
    if (s) this.controller.remove(s.id);
  }

  /** Opens the selected chest (from build mode). */
  openSelected(): void {
    const s = this.controller.selected;
    if (s?.type === 'storageChest') this.openChest(s.id);
  }

  // ---------------------------------------------------------------- input

  /** Per fixed step: the left stick moves the placement cursor (camera-relative world vector). */
  step(dt: number, move: { x: number; z: number }): void {
    const p = this.controller.placing;
    if (p && (move.x || move.z)) {
      this.drag = null;
      this.controller.moveCursor(move.x * CURSOR_SPEED * dt, move.z * CURSOR_SPEED * dt);
    }
    this.stepChest();
  }

  /**
   * A tap on the world in build mode: moves the preview there, or selects the structure tapped.
   * Returns true if handled. `ground` is the ground point under the tap (if any).
   */
  handleTap(raycaster: Raycaster, ground: Vector3 | null): boolean {
    const c = this.controller;
    if (!c.active) {
      // Outside build mode: tapping a chest walks there and opens it.
      const hit = this.pickStructure(raycaster, ground);
      if (hit?.type !== 'storageChest') return false;
      if (this.inReachOf(hit)) this.openChest(hit.id);
      else {
        this.autoChest = hit.id;
        const front = this.chestFront(hit);
        this.d.player.moveTo(front.x, front.z);
      }
      return true;
    }
    if (c.placing) {
      if (ground) {
        this.controller.setCursor(ground.x, ground.z);
        this.d.audio.play('select', 0.6);
      }
      return true;
    }
    const hit = this.pickStructure(raycaster, ground);
    c.select(hit ? hit.id : null);
    if (hit) this.d.audio.play('select');
    return hit !== null;
  }

  /** A finger went down at a ground point: start dragging the preview if it's on it. */
  beginDrag(ground: Vector3 | null): boolean {
    const p = this.controller.placing;
    if (!p || !ground) return false;
    const fp = grow(footprintOf(p.type, p.x, p.z, p.rot), 0.9);
    if (!footprintContains(fp, ground.x, ground.z)) return false;
    this.drag = { dx: p.cx - ground.x, dz: p.cz - ground.z };
    return true;
  }

  moveDrag(ground: Vector3 | null): void {
    if (!this.drag || !ground) return;
    this.controller.setCursor(ground.x + this.drag.dx, ground.z + this.drag.dz);
  }

  endDrag(): void {
    this.drag = null;
  }

  private pickStructure(raycaster: Raycaster, ground: Vector3 | null): PlacedStructure | null {
    const hit = this.view.pick(raycaster);
    const st = this.controller.state;
    if (hit) return st.structures.get(hit.id) ?? null;
    if (!ground) return null;
    // Small things are easier to tap on the ground around them.
    let best: PlacedStructure | null = null;
    let bestD = Infinity;
    for (const s of st.structures.values()) {
      const fp = footprintOf(s.type, s.x, s.z, s.rot);
      if (!footprintContains(fp, ground.x, ground.z, 0.35)) continue;
      const dd = Math.hypot(ground.x - s.x, ground.z - s.z);
      if (dd < bestD) {
        best = s;
        bestD = dd;
      }
    }
    return best;
  }

  /** Where a new preview starts: a few metres ahead, pulled into the nearest plot nearby. */
  private startPoint(type: BuildableId): { x: number; z: number } {
    const p = this.d.player;
    const def = BUILDABLES[type];
    const ahead = 1.6 + Math.max(def.w, def.d) / 2;
    const x = p.x + Math.sin(p.yaw) * ahead;
    const z = p.z + Math.cos(p.yaw) * ahead;
    let best: { zone: BuildZone; x: number; z: number; d: number } | null = null;
    for (const zone of BUILD_ZONES) {
      const mx = Math.min(def.w, def.d) / 2 + 0.2;
      const cx = clamp(x, zone.x0 + mx, zone.x1 - mx);
      const cz = clamp(z, zone.z0 + mx, zone.z1 - mx);
      const dd = Math.hypot(cx - x, cz - z);
      if (!best || dd < best.d) best = { zone, x: cx, z: cz, d: dd };
    }
    if (best && best.d < 16) return { x: best.x, z: best.z };
    if (best && best.d >= 16) this.d.say(`The nearest building plot is ${best.zone.name}`);
    return { x, z };
  }

  // ---------------------------------------------------------------- events

  private onModeChange(mode: BuildMode): void {
    // A structure being moved is hidden; it shows again once the move ends either way.
    const movingId = mode.kind === 'placing' ? (mode.moving?.id ?? null) : null;
    if (this.hiddenId !== null && this.hiddenId !== movingId) {
      const s = this.controller.state.structures.get(this.hiddenId);
      if (s) this.view.add(s, false);
      this.hiddenId = null;
    }
    if (movingId !== null && this.hiddenId === null && mode.kind === 'placing' && mode.moving) {
      this.view.remove(mode.moving, false);
      this.hiddenId = movingId;
    }
    if (mode.kind === 'off') this.drag = null;
  }

  private onPlaced(s: PlacedStructure, moved: boolean): void {
    const d = this.d;
    if (moved) this.view.refresh(s, true);
    else this.view.add(s, true);
    d.inventoryChanged();
    if (!moved) d.onEvent?.({ type: 'build', structure: s.type });
    const def = BUILDABLES[s.type];
    this.dust(s, def.category === 'buildings' ? 14 : 6);
    d.particles.emit(
      'chips',
      s.x,
      this.groundY(s) + 0.4,
      s.z,
      def.category === 'buildings' ? 10 : 4,
    );
    d.audio.play('place');
    // A few hammer blows while it goes up (if the player is nearby).
    const near = Math.hypot(d.player.x - s.x, d.player.z - s.z) < 14;
    const blows = moved ? 1 : Math.max(1, Math.round(def.buildTime / 0.4));
    if (near && !this.placing) d.player.faceToward(s.x, s.z);
    for (let i = 0; i < blows; i++) {
      setTimeout(
        () => {
          if (near && !this.placing) d.model.playAction('hammer', 0.38, 0.22, 'hammer');
          d.audio.play('hammer', 0.8 + Math.random() * 0.3);
          if (i % 2 === 0) this.dust(s, 3);
        },
        60 + i * 380,
      );
    }
    if (!moved)
      setTimeout(() => {
        d.audio.play('buildDone');
        d.particles.emit('sparkle', s.x, this.groundY(s) + def.h * 0.6, s.z, 8);
      }, def.buildTime * 1000);
    this.nudgePlayerOut(s);
  }

  private onRemoved(s: PlacedStructure, lost: readonly Cost[]): void {
    this.view.remove(s, true);
    this.dust(s, 10);
    this.d.particles.emit('chips', s.x, this.groundY(s) + 0.3, s.z, 8);
    this.d.audio.play('demolish');
    this.d.inventoryChanged();
    if (this.chest.value?.id === s.id) this.closeChest();
    this.d.say(
      lost.length
        ? `Your satchel is full: some ${BUILDABLES[s.type].name.toLowerCase()} materials were lost`
        : `${BUILDABLES[s.type].name} taken down: materials returned`,
    );
  }

  private groundY(s: PlacedStructure): number {
    return this.d.terrainHeight(s.x, s.z);
  }

  private dust(s: PlacedStructure, n: number): void {
    const def = BUILDABLES[s.type];
    const fp = footprintOf(s.type, s.x, s.z, s.rot);
    const y = this.groundY(s);
    for (let i = 0; i < n; i++) {
      const lx = (Math.random() * 2 - 1) * fp.hw;
      const lz = (Math.random() < 0.5 ? -1 : 1) * fp.hd;
      const [u, v] =
        Math.random() < 0.5
          ? [lx, lz]
          : [(Math.random() < 0.5 ? -1 : 1) * fp.hw, (Math.random() * 2 - 1) * fp.hd];
      const c = Math.cos(s.rot);
      const sn = Math.sin(s.rot);
      this.d.particles.emit(
        'dust',
        s.x + u * c + v * sn,
        y + 0.1,
        s.z - u * sn + v * c,
        1,
        undefined,
        undefined,
        def.w > 2 ? 0.4 : 0.15,
      );
    }
  }

  /** If a new solid structure landed on the player, step them out of it. */
  private nudgePlayerOut(s: PlacedStructure): void {
    const p = this.d.player;
    const col = this.d.collision;
    if (BUILDABLES[s.type].collider.kind === 'none' || !col.overlaps(p.x, p.z, 0.35)) return;
    for (let r = 0.5; r < 8; r += 0.25) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const x = p.x + Math.sin(a) * r;
        const z = p.z + Math.cos(a) * r;
        if (col.isWalkable(x, z) && !col.overlaps(x, z, 0.38)) {
          p.x = p.prevX = x;
          p.z = p.prevZ = z;
          p.cancelMoveTo();
          return;
        }
      }
    }
  }

  // ---------------------------------------------------------------- chests

  private chestFront(s: PlacedStructure): { x: number; z: number } {
    const d = BUILDABLES[s.type].d / 2 + 0.75;
    return { x: s.x + Math.sin(s.rot) * d, z: s.z + Math.cos(s.rot) * d };
  }

  private inReachOf(s: PlacedStructure): boolean {
    const fp = footprintOf(s.type, s.x, s.z, s.rot);
    return footprintContains(fp, this.d.player.x, this.d.player.z, CHEST_REACH - 0.5);
  }

  /** The chest the player is facing within reach (for the action button). */
  private findChestAhead(): PlacedStructure | null {
    const p = this.d.player;
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    let best: PlacedStructure | null = null;
    let bestD = Infinity;
    for (const s of this.controller.state.structures.values()) {
      if (s.type !== 'storageChest') continue;
      const dx = s.x - p.x;
      const dz = s.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist > CHEST_REACH + 0.4 || dist >= bestD) continue;
      if (dist > 0.6 && (dx * fx + dz * fz) / dist < 0.2) continue;
      best = s;
      bestD = dist;
    }
    return best;
  }

  private stepChest(): void {
    const c = this.controller;
    const open = this.chest.value;
    // Walking away closes the chest.
    if (open) {
      const s = c.state.structures.get(open.id);
      if (!s || (!c.active && !this.inReachOf(s))) this.closeChest();
    }
    if (this.autoChest !== null) {
      const s = c.state.structures.get(this.autoChest);
      if (!s || c.active) this.autoChest = null;
      else if (this.inReachOf(s)) {
        this.autoChest = null;
        this.d.player.cancelMoveTo();
        this.d.player.faceToward(s.x, s.z);
        this.openChest(s.id);
      } else if (!this.d.player.moveTarget) this.autoChest = null;
    }
    const ahead = c.active ? null : (this.findChestAhead()?.id ?? null);
    if (ahead !== this.chestAhead.value) this.chestAhead.value = ahead;
  }

  /** The action button by a chest. */
  pressChest(): void {
    const id = this.chestAhead.value;
    if (id === null) return;
    if (this.chest.value?.id === id) this.closeChest();
    else this.openChest(id);
  }

  openChest(id: number): void {
    if (!this.controller.state.chests.has(id)) return;
    this.view.setChestOpen(id);
    this.d.audio.play('chestOpen');
    this.publishChest(id);
  }

  closeChest(): void {
    if (!this.chest.value) return;
    this.chest.value = null;
    this.view.setChestOpen(null);
    this.d.audio.play('chestClose');
  }

  /** Moves a stack between the open chest and the bag. */
  transfer(fromChest: boolean, slot: number): void {
    const open = this.chest.value;
    const chest = open && this.controller.state.chests.get(open.id);
    if (!open || !chest) return;
    const [from, to] = fromChest ? [chest, this.d.inventory] : [this.d.inventory, chest];
    const moved = transferSlot(from, to, slot);
    if (moved === 0) {
      this.d.audio.play('deny');
      this.d.say(fromChest ? 'Your satchel is full' : 'The chest is full');
      return;
    }
    this.afterTransfer(open.id);
  }

  /** Stores everything but tools (true) or takes everything out (false). */
  transferAll(store: boolean): void {
    const open = this.chest.value;
    const chest = open && this.controller.state.chests.get(open.id);
    if (!open || !chest) return;
    const moved = store
      ? transferAll(this.d.inventory, chest, true)
      : transferAll(chest, this.d.inventory, false);
    if (moved === 0) {
      this.d.audio.play('deny');
      this.d.say(store ? 'Nothing to store' : 'Nothing to take');
      return;
    }
    this.afterTransfer(open.id);
  }

  private afterTransfer(id: number): void {
    this.chestRevision++;
    this.d.audio.play('pickup', 0.7);
    this.d.inventoryChanged();
    this.publishChest(id);
    this.controller.recheck();
  }

  private publishChest(id: number): void {
    const chest = this.controller.state.chests.get(id);
    if (!chest) return;
    this.chest.value = {
      id,
      chest: chest.slots.map((s) => (s ? { ...s } : null)),
      bag: this.d.inventory.slots.map((s) => (s ? { ...s } : null)),
    };
  }

  // ---------------------------------------------------------------- per frame

  update(dt: number): void {
    const c = this.controller;
    const p = c.placing;
    if (p) {
      this.view.showPreview(p.type, p.x, p.check.y, p.z, p.rot, p.check.ok, stepOf(c.snap));
    } else this.view.hidePreview();
    this.view.showSelection(c.selected);
    this.view.showZones(c.active);
    this.view.update(dt, this.d.player);
    this.d.rig.setOverhead(p !== null);

    if (c.uiRevision !== this.uiSeen) {
      this.uiSeen = c.uiRevision;
      this.hud.value = this.hudState();
    }
  }

  /** Called when the bag changes elsewhere (affordability, the open chest). */
  inventoryUpdated(): void {
    this.controller.recheck();
    const open = this.chest.value;
    if (open) this.publishChest(open.id);
  }

  private hudState(): BuildHud {
    const m = this.controller.mode;
    switch (m.kind) {
      case 'off':
        return { kind: 'off' };
      case 'browse':
        return { kind: 'browse' };
      case 'placing':
        return {
          kind: 'placing',
          type: m.type,
          valid: m.check.ok,
          message: m.check.message,
          zone: m.check.zone?.name ?? null,
          moving: m.moving !== null,
          missing: m.check.missing,
        };
      case 'selected': {
        const s = this.controller.state.structures.get(m.id);
        if (!s) return { kind: 'browse' };
        return {
          kind: 'selected',
          id: s.id,
          type: s.type,
          isChest: s.type === 'storageChest',
          chestEmpty: isChestEmpty(this.controller.state, s.id),
        };
      }
    }
  }

  /** Ground point of the preview (for tests). */
  previewWorld(): Vector3 | null {
    const p = this.controller.placing;
    return p ? this.tmp.set(p.x, p.check.y, p.z) : null;
  }

  serialize(): Pick<SaveData, 'buildings'> {
    return { buildings: serializeBuilding(this.controller.state) };
  }

  dispose(): void {
    this.view.dispose();
  }
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const stepOf = (mode: SnapMode): number => (mode === 'free' ? 0 : Number(mode));
