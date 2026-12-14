import { signal } from '@preact/signals';
import {
  type BufferGeometry,
  BoxGeometry,
  Color,
  CylinderGeometry,
  Matrix4,
  Mesh,
  type Raycaster,
  type Scene,
  Vector3,
} from 'three';
import type { PlayerController } from '../../actors/player/PlayerController';
import type { PlayerModel } from '../../actors/player/PlayerModel';
import type { AudioManager } from '../../audio/AudioManager';
import type { CameraRig } from '../../camera/CameraRig';
import { ANIMALS, type AnimalKind, CHICKENS_PER_COOP, FEED_ITEM } from '../../data/animals';
import type { ItemId } from '../../data/items';
import { MARKER_Y } from '../../gameplay/animals/animals.models';
import {
  type AnimalsSave,
  deserializeAnimals,
  serializeAnimals,
} from '../../gameplay/animals/animals.save';
import {
  type AnimalAction,
  type AnimalHome,
  type AnimalsState,
  type AnimalState,
  actionFor,
  addAnimal,
  advanceProduction,
  collect,
  coopWithRoom,
  createAnimalsState,
  feed,
  hearts,
  pet,
  rehomeChickens,
} from '../../gameplay/animals/animals.system';
import { type AnimalPose, AnimalsView, type EggPose } from '../../gameplay/animals/animals.view';
import { buildableModel } from '../../gameplay/building/building.models';
import type { InventoryState } from '../../gameplay/inventory/inventory.state';
import { countItem } from '../../gameplay/inventory/inventory.system';
import { mergeParts, part } from '../../render/geometry';
import type { WorldMaterials } from '../../render/materials';
import type { SaveData } from '../../save/schema';
import type { CollisionWorld } from '../../world/collision';
import type { Particles } from '../../world/effects/Particles';
import {
  DUCK_NEST,
  DUCK_POND,
  HAY_FEEDER,
  PASTURE,
  STARTER_COOP,
  WATER_LEVEL,
  WATER_TROUGH,
} from '../../world/layout/valley';

/** A built coop, as the building feature reports it. */
export interface CoopInfo {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  readonly rot: number;
}

/** What the HUD shows about the animal (or egg) in front of the player. */
export interface AnimalTargetInfo {
  readonly id: number;
  readonly kind: AnimalKind;
  readonly name: string;
  readonly hearts: number;
  readonly action: AnimalAction | null;
  readonly verb: string;
  /** Item the action gives or takes (for the button icon). */
  readonly icon: ItemId | null;
}

export type AnimalEvent =
  | {
      readonly type: 'collect';
      readonly kind: AnimalKind;
      readonly item: ItemId;
      readonly qty: number;
    }
  | { readonly type: 'pet'; readonly kind: AnimalKind }
  | { readonly type: 'feed'; readonly kind: AnimalKind };

export interface AnimalsDeps {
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
  readonly terrainHeight: (x: number, z: number) => number;
  readonly day: () => number;
  readonly showPickups: (
    x: number,
    y: number,
    z: number,
    items: readonly { item: ItemId; qty: number }[],
  ) => void;
  readonly say: (text: string) => void;
  readonly inventoryChanged: () => void;
  readonly onEvent?: (e: AnimalEvent) => void;
}

type Mode = 'idle' | 'walk' | 'graze' | 'dabble' | 'flee';

/** Per-animal motion (not saved: only positions are). */
interface Brain {
  mode: Mode;
  timer: number;
  tx: number;
  tz: number;
  phase: number;
  walk: number;
  head: number;
  headBob: number;
  tilt: number;
  tail: number;
  y: number;
  callTimer: number;
  readonly tint: Color;
  /** Solid animals' collider (so the player bumps into cows). */
  readonly tag: object;
  colX: number;
  colZ: number;
}

interface Obstacle {
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

interface Candidate {
  readonly animal: AnimalState;
  readonly action: AnimalAction | null;
  readonly x: number;
  readonly z: number;
  readonly atEgg: boolean;
}

const VERB: Record<AnimalAction, string> = { collect: '', pet: 'Pet', feed: 'Feed' };
const CHICKEN_TINTS = [0xffffff, 0xe9b98c, 0xc78a58, 0xf6e3c2];
const SHEEP_TINTS = [0xffffff, 0xf1eadc, 0xe6ddcc];
const COW_TINTS = [0xffffff, 0xf3e6d6];
const HEARING = 26;
const MARGIN = 1.0;
/** Where the hens' starter coop door opens (eggs are laid at the foot of its ramp). */
const COOP_DOOR_LOCAL = { x: -0.75, z: 1.65 } as const;

/** Local (lx, lz) of something rotated by `rot` at (x, z) → world. */
const toWorld = (x: number, z: number, rot: number, lx: number, lz: number) => ({
  x: x + lx * Math.cos(rot) + lz * Math.sin(rot),
  z: z - lx * Math.sin(rot) + lz * Math.cos(rot),
});

/**
 * The farm animals in the running game: the starter flock in the pasture and the ducks on the
 * lake, wandering, grazing and calling; their produce (eggs on the ground, milk, wool); petting
 * and feeding; and the hens that move into the coops the player builds.
 */
export class AnimalsFeature {
  readonly target = signal<AnimalTargetInfo | null>(null);
  readonly state: AnimalsState;
  readonly view: AnimalsView;
  private readonly brains = new Map<number, Brain>();
  private readonly props: Mesh;
  private readonly pastureObstacles: Obstacle[];
  private coops = new Map<number, CoopInfo>();
  private candidate: Candidate | null = null;
  private auto: { id: number; egg: boolean } | null = null;
  private changes = 0;
  private lastTargetKey = '';
  private readonly poses: AnimalPose[] = [];
  private readonly eggs: EggPose[] = [];
  private readonly markers: Vector3[] = [];
  private markerPool: Vector3[] = [];
  private night = false;

  constructor(private readonly d: AnimalsDeps) {
    const loaded = deserializeAnimals(d.save?.animals ?? null);
    this.state = loaded ?? createAnimalsState();
    if (!loaded) this.addStarterAnimals();
    this.view = new AnimalsView(d.scene, d.materials);

    // The pasture's furniture: the starter coop, a water trough and a hay feeder.
    this.props = new Mesh(this.buildPasturePieces(), d.materials.flat);
    this.props.castShadow = true;
    this.props.receiveShadow = true;
    d.scene.add(this.props);
    d.collision.addBox(STARTER_COOP.x, STARTER_COOP.z, 1.3, 1.0, STARTER_COOP.rotY);
    d.collision.addBox(WATER_TROUGH.x, WATER_TROUGH.z, 0.85, 0.36, WATER_TROUGH.rotY);
    d.collision.addCircle(HAY_FEEDER.x, HAY_FEEDER.z, 0.62);
    const coopCentre = toWorld(STARTER_COOP.x, STARTER_COOP.z, STARTER_COOP.rotY, -0.3, -0.1);
    this.pastureObstacles = [
      { ...coopCentre, r: 1.75 },
      { x: WATER_TROUGH.x, z: WATER_TROUGH.z, r: 1.0 },
      { x: HAY_FEEDER.x, z: HAY_FEEDER.z, r: 0.8 },
    ];

    for (const a of this.state.animals.values()) this.wake(a);
  }

  // ---------------------------------------------------------------- setup

  private addStarterAnimals(): void {
    const s = this.state;
    const p = PASTURE;
    const spots: [AnimalKind, number, number][] = [
      ['cow', 37.5, 0.5],
      ['cow', 40.5, 5.5],
      ['sheep', 36.5, 5.2],
      ['sheep', 38.2, 6.6],
      ['sheep', 42.8, 4.4],
      ['chicken', 41.2, 1.2],
      ['chicken', 40.2, -0.8],
      ['chicken', 39.6, 2.2],
    ];
    for (const [kind, x, z] of spots) {
      const a = addAnimal(s, kind, 'pasture', Math.min(Math.max(x, p.x0 + 1), p.x1 - 1), z);
      a.yaw = Math.random() * Math.PI * 2;
      // Stagger the first products so they don't all come at once.
      a.produce = ANIMALS[kind].produceSeconds * (0.35 + Math.random() * 0.4);
    }
    // One cow is ready to milk and an egg waits by the coop, so the first visit shows how.
    const cow = [...s.animals.values()].find((a) => a.kind === 'cow');
    if (cow) cow.ready = true;
    const hen = [...s.animals.values()].find((a) => a.kind === 'chicken');
    if (hen) hen.ready = true;
    for (const [x, z] of [
      [35.5, 39],
      [38.5, 41.5],
      [36.5, 43],
    ] as const) {
      const a = addAnimal(s, 'duck', 'lake', x, z);
      a.yaw = Math.random() * Math.PI * 2;
      a.produce = ANIMALS.duck.produceSeconds * (0.3 + Math.random() * 0.5);
    }
  }

  private buildPasturePieces(): BufferGeometry {
    const ground = (x: number, z: number) => this.d.terrainHeight(x, z);
    const parts: BufferGeometry[] = [];
    const coop = buildableModel('chickenCoop');
    parts.push(
      coop.solid
        .clone()
        .applyMatrix4(
          new Matrix4()
            .makeRotationY(STARTER_COOP.rotY)
            .setPosition(
              STARTER_COOP.x,
              ground(STARTER_COOP.x, STARTER_COOP.z) - 0.04,
              STARTER_COOP.z,
            ),
        ),
    );
    if (coop.glow) coop.glow.dispose();
    if (coop.moving) coop.moving.geometry.dispose();
    coop.solid.dispose();

    const t = WATER_TROUGH;
    const ty = ground(t.x, t.z);
    parts.push(
      mergeParts([
        part(new BoxGeometry(1.6, 0.42, 0.62), 0x8b5e36, { pos: [0, 0.3, 0] }),
        part(new BoxGeometry(1.46, 0.04, 0.48), 0x4f8fa6, { pos: [0, 0.48, 0] }),
        part(new BoxGeometry(0.12, 0.18, 0.7), 0x5e3d25, { pos: [-0.72, 0.09, 0] }),
        part(new BoxGeometry(0.12, 0.18, 0.7), 0x5e3d25, { pos: [0.72, 0.09, 0] }),
      ]).applyMatrix4(new Matrix4().makeRotationY(t.rotY).setPosition(t.x, ty, t.z)),
    );
    const f = HAY_FEEDER;
    const fy = ground(f.x, f.z);
    const feeder: BufferGeometry[] = [
      part(new CylinderGeometry(0.55, 0.5, 0.5, 10), 0x8b5e36, { pos: [0, 0.3, 0] }),
      part(new CylinderGeometry(0.5, 0.42, 0.35, 10), 0xd9b25a, { pos: [0, 0.62, 0] }),
      part(new CylinderGeometry(0.06, 0.06, 1.5, 6), 0x5e3d25, { pos: [0, 0.75, 0] }),
      part(new CylinderGeometry(0.1, 0.62, 0.36, 10), 0x7a4a2c, { pos: [0, 1.55, 0] }),
    ];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      feeder.push(
        part(new BoxGeometry(0.06, 0.22, 0.18), 0xe2c06c, {
          pos: [Math.cos(a) * 0.38, 0.82, Math.sin(a) * 0.38],
          rot: [0.4, -a, 0],
        }),
      );
    }
    parts.push(mergeParts(feeder).applyMatrix4(new Matrix4().setPosition(f.x, fy, f.z)));
    return mergeParts(parts);
  }

  /** Gives an animal its motion state (on load, or when it arrives). */
  private wake(a: AnimalState): void {
    if (this.brains.has(a.id)) return;
    const tints =
      a.kind === 'chicken'
        ? CHICKEN_TINTS
        : a.kind === 'sheep'
          ? SHEEP_TINTS
          : a.kind === 'cow'
            ? COW_TINTS
            : [0xffffff];
    const b: Brain = {
      mode: 'idle',
      timer: Math.random() * 3,
      tx: a.x,
      tz: a.z,
      phase: Math.random() * 6,
      walk: 0,
      head: 0,
      headBob: 0,
      tilt: 0,
      tail: 0,
      y: 0,
      callTimer: 4 + Math.random() * 20,
      tint: new Color(tints[a.id % tints.length]),
      tag: {},
      colX: NaN,
      colZ: NaN,
    };
    this.brains.set(a.id, b);
    // Animals saved somewhere they can no longer be (a moved coop) start over at home.
    if (!this.inHome(a, a.x, a.z, ANIMALS[a.kind].radius)) {
      const spot = this.randomSpot(a);
      a.x = spot.x;
      a.z = spot.z;
    }
    b.y = this.heightAt(a, a.x, a.z);
    if (a.ready && ANIMALS[a.kind].lays && !a.egg) a.egg = this.nestSpot(a);
  }

  // ---------------------------------------------------------------- homes

  /** The coops the player has built (call when buildings change). */
  syncCoops(coops: readonly CoopInfo[]): void {
    this.coops = new Map(coops.map((c) => [c.id, c]));
    const ids = coops.map((c) => c.id);
    for (const a of rehomeChickens(this.state, ids)) {
      const spot = this.randomSpot(a);
      a.x = spot.x;
      a.z = spot.z;
      if (a.egg) a.egg = this.nestSpot(a);
      this.changes++;
    }
    // Hens whose coop moved: their eggs follow the door.
    for (const a of this.state.animals.values())
      if (a.home.startsWith('coop:') && a.egg) a.egg = this.nestSpot(a);
    // A newly built coop comes with two hens.
    const fresh = coops.filter((c) => c.id > this.state.stockedCoops);
    for (const c of fresh) {
      const door = this.coopDoor(c);
      for (let i = 0; i < 2; i++) {
        const a = addAnimal(this.state, 'chicken', `coop:${c.id}`, door.x, door.z);
        a.produce = ANIMALS.chicken.produceSeconds * (0.4 + i * 0.25);
        this.wake(a);
      }
      this.d.say('Two hens moved into your new coop!');
      this.d.audio.play('cluck', 0.9);
      this.state.stockedCoops = Math.max(this.state.stockedCoops, c.id);
      this.changes++;
    }
  }

  /** Adds a bought animal at its home. Returns false if there's no room. */
  adopt(kind: AnimalKind): boolean {
    let home: AnimalHome = kind === 'duck' ? 'lake' : 'pasture';
    if (kind === 'chicken') {
      const room = coopWithRoom(this.state, [...this.coops.keys()]);
      if (!room) return false;
      home = room;
    }
    const a = addAnimal(this.state, kind, home, 0, 0);
    const spot = this.randomSpot(a);
    a.x = spot.x;
    a.z = spot.z;
    this.wake(a);
    this.changes++;
    return true;
  }

  /** Room for another hen in some coop. */
  get chickenRoom(): number {
    const coops = [...this.coops.keys()];
    let room = 0;
    for (const home of ['pasture', ...coops.map((id) => `coop:${id}`)] as AnimalHome[]) {
      let n = 0;
      for (const a of this.state.animals.values()) if (a.kind === 'chicken' && a.home === home) n++;
      room += Math.max(0, CHICKENS_PER_COOP - n);
    }
    return room;
  }

  count(kind: AnimalKind): number {
    let n = 0;
    for (const a of this.state.animals.values()) if (a.kind === kind) n++;
    return n;
  }

  private coopDoor(c: CoopInfo): { x: number; z: number } {
    return toWorld(c.x, c.z, c.rot, COOP_DOOR_LOCAL.x, COOP_DOOR_LOCAL.z);
  }

  /** Where an egg is laid: by the coop's ramp, or in the ducks' nest on the shore. */
  private nestSpot(a: AnimalState): { x: number; z: number } {
    let base: { x: number; z: number };
    if (a.kind === 'duck') base = DUCK_NEST;
    else if (a.home.startsWith('coop:')) {
      const c = this.coops.get(Number(a.home.slice(5)));
      base = c ? this.coopDoor(c) : this.starterDoor();
    } else base = this.starterDoor();
    // Spread the eggs around the spot (a few per nest).
    const taken = [...this.state.animals.values()].filter(
      (o) => o !== a && o.egg && Math.hypot(o.egg.x - base.x, o.egg.z - base.z) < 1.4,
    ).length;
    const ang = taken * 2.4 + (a.kind === 'duck' ? 0.6 : 0);
    const r = taken === 0 ? 0.15 : 0.35 + 0.12 * taken;
    return { x: base.x + Math.cos(ang) * r, z: base.z + Math.sin(ang) * r };
  }

  private starterDoor(): { x: number; z: number } {
    return toWorld(
      STARTER_COOP.x,
      STARTER_COOP.z,
      STARTER_COOP.rotY,
      COOP_DOOR_LOCAL.x,
      COOP_DOOR_LOCAL.z,
    );
  }

  private inHome(a: AnimalState, x: number, z: number, r: number): boolean {
    if (a.home === 'lake') {
      const dx = x - DUCK_POND.x;
      const dz = z - DUCK_POND.z;
      return (
        dx * dx + dz * dz < DUCK_POND.radius ** 2 && this.d.terrainHeight(x, z) < WATER_LEVEL - 0.3
      );
    }
    if (a.home === 'pasture') {
      const p = PASTURE;
      if (
        x < p.x0 + MARGIN + r ||
        x > p.x1 - MARGIN - r ||
        z < p.z0 + MARGIN + r ||
        z > p.z1 - MARGIN - r
      )
        return false;
      for (const o of this.pastureObstacles)
        if (Math.hypot(x - o.x, z - o.z) < o.r + r) return false;
      return true;
    }
    const c = this.coops.get(Number(a.home.slice(5)));
    if (!c) return false;
    const door = this.coopDoor(c);
    if (Math.hypot(x - door.x, z - door.z) > 3.4) return false;
    return this.d.collision.isWalkable(x, z) && !this.d.collision.overlaps(x, z, r);
  }

  private randomSpot(a: AnimalState): { x: number; z: number } {
    const r = ANIMALS[a.kind].radius;
    for (let i = 0; i < 30; i++) {
      let x: number;
      let z: number;
      if (a.home === 'lake') {
        const ang = Math.random() * Math.PI * 2;
        const d = Math.sqrt(Math.random()) * DUCK_POND.radius;
        x = DUCK_POND.x + Math.cos(ang) * d;
        z = DUCK_POND.z + Math.sin(ang) * d;
      } else if (a.home === 'pasture') {
        x = PASTURE.x0 + Math.random() * (PASTURE.x1 - PASTURE.x0);
        z = PASTURE.z0 + Math.random() * (PASTURE.z1 - PASTURE.z0);
      } else {
        const c = this.coops.get(Number(a.home.slice(5)));
        const door = c ? this.coopDoor(c) : this.starterDoor();
        const ang = Math.random() * Math.PI * 2;
        const d = 0.6 + Math.random() * 2.6;
        x = door.x + Math.cos(ang) * d;
        z = door.z + Math.sin(ang) * d;
      }
      if (this.inHome(a, x, z, r)) return { x, z };
    }
    // Fall back to the middle of home.
    if (a.home === 'lake') return { x: DUCK_POND.x, z: DUCK_POND.z };
    if (a.home === 'pasture') return { x: 38.5, z: 3.5 };
    const c = this.coops.get(Number(a.home.slice(5)));
    return c ? this.coopDoor(c) : this.starterDoor();
  }

  private heightAt(a: AnimalState, x: number, z: number): number {
    return a.kind === 'duck' ? WATER_LEVEL - 0.02 : this.d.collision.groundHeight(x, z);
  }

  // ---------------------------------------------------------------- simulation

  get revision(): number {
    return this.changes;
  }

  /** Called at dawn: nothing to reset (petting and feeding are per day number). */
  setNight(night: boolean): void {
    this.night = night;
  }

  step(dt: number): void {
    // Produce.
    for (const a of advanceProduction(this.state, dt)) {
      if (ANIMALS[a.kind].lays) a.egg = this.nestSpot(a);
      this.changes++;
    }
    const px = this.d.player.x;
    const pz = this.d.player.z;
    const list = [...this.state.animals.values()];
    for (const a of list) this.think(a, dt, px, pz);
    this.separate(list, dt);
    for (const a of list) this.syncCollider(a);
    this.findTarget();
    this.stepAuto();
  }

  private think(a: AnimalState, dt: number, px: number, pz: number): void {
    const b = this.brains.get(a.id);
    if (!b) return;
    const def = ANIMALS[a.kind];
    b.timer -= dt;
    // Too close to the player: step away (hens scatter; cows amble aside).
    const dpx = a.x - px;
    const dpz = a.z - pz;
    const dp = Math.hypot(dpx, dpz);
    const personal = def.radius + (a.kind === 'chicken' ? 1.1 : 0.75);
    if (dp < personal && b.mode !== 'flee' && a.kind !== 'duck') {
      const ang = Math.atan2(dpx, dpz) + (Math.random() - 0.5) * 0.8;
      const d = a.kind === 'chicken' ? 2.2 : 1.6;
      const tx = a.x + Math.sin(ang) * d;
      const tz = a.z + Math.cos(ang) * d;
      if (this.inHome(a, tx, tz, def.radius)) {
        b.mode = 'flee';
        b.tx = tx;
        b.tz = tz;
        b.timer = 2.5;
      }
    }

    if (b.timer <= 0 && b.mode !== 'walk' && b.mode !== 'flee') this.choose(a, b);

    let speed = 0;
    if (b.mode === 'walk' || b.mode === 'flee') {
      const dx = b.tx - a.x;
      const dz = b.tz - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.12 || b.timer < -12) {
        b.mode = 'idle';
        b.timer = 1 + Math.random() * 3;
      } else {
        speed = def.speed * (b.mode === 'flee' ? (a.kind === 'chicken' ? 2.6 : 1.5) : 1);
        const step = Math.min(dist, speed * dt);
        const nx = a.x + (dx / dist) * step;
        const nz = a.z + (dz / dist) * step;
        // Don't walk into the player.
        if (Math.hypot(nx - px, nz - pz) < def.radius + 0.4 && b.mode !== 'flee') {
          b.mode = 'idle';
          b.timer = 1.5;
        } else if (this.inHome(a, nx, nz, def.radius)) {
          a.x = nx;
          a.z = nz;
        } else {
          b.mode = 'idle';
          b.timer = 0.5 + Math.random();
        }
        // Turn toward where it's going.
        const want = Math.atan2(dx, dz);
        a.yaw += wrap(want - a.yaw) * Math.min(1, dt * (a.kind === 'chicken' ? 10 : 4));
      }
    }

    // Animation.
    const walking = speed > 0 ? 1 : 0;
    b.walk += (walking - b.walk) * Math.min(1, dt * 6);
    const stride = a.kind === 'cow' ? 4.2 : a.kind === 'sheep' ? 5.5 : a.kind === 'chicken' ? 9 : 5;
    b.phase += dt * stride * (speed / def.speed) * (speed > 0 ? 1 : 0);
    let head = 0;
    let headBob = 0;
    let tilt = 0;
    const t = performance.now() / 1000 + a.id * 1.7;
    switch (b.mode) {
      case 'graze':
        if (a.kind === 'chicken') {
          // Quick pecks.
          head = Math.max(0, Math.sin(t * 7)) > 0.6 ? 1.1 : 0.5;
        } else head = 0.75 + Math.sin(t * 2.2) * 0.06;
        break;
      case 'dabble':
        tilt = -1.15;
        break;
      default:
        if (a.kind === 'chicken') headBob = Math.sin(b.phase) * 0.05 * b.walk;
        if (this.night && b.mode === 'idle' && a.kind !== 'duck') head = 0.28;
    }
    b.head += (head - b.head) * Math.min(1, dt * (a.kind === 'chicken' ? 14 : 4));
    b.headBob = headBob;
    b.tilt += (tilt - b.tilt) * Math.min(1, dt * 5);
    b.tail = Math.sin(t * (a.kind === 'cow' ? 1.6 : 5)) * (a.kind === 'cow' ? 0.35 : 0.15);
    const ground = this.heightAt(a, a.x, a.z);
    b.y += (ground - b.y) * Math.min(1, dt * 12);

    // Calls.
    b.callTimer -= dt;
    if (b.callTimer <= 0) {
      b.callTimer = (this.night ? 30 : 9) + Math.random() * (this.night ? 50 : 22);
      if (dp < HEARING && !(this.night && a.kind !== 'duck' && Math.random() < 0.7))
        this.call(a, dp);
    }
  }

  /** Picks the next thing to do. */
  private choose(a: AnimalState, b: Brain): void {
    const r = Math.random();
    if (this.night && a.kind !== 'duck') {
      // Settles down for the night; only now and then shuffles.
      b.mode = r < 0.1 ? 'walk' : 'idle';
      b.timer = 6 + Math.random() * 10;
      if (b.mode === 'walk') this.pickTarget(a, b, 1.5);
      return;
    }
    if (a.kind === 'duck') {
      if (r < 0.55) {
        b.mode = 'walk';
        this.pickTarget(a, b, 4);
      } else if (r < 0.8) {
        b.mode = 'dabble';
        b.timer = 1.2 + Math.random() * 1.5;
      } else {
        b.mode = 'idle';
        b.timer = 2 + Math.random() * 3;
      }
      return;
    }
    const grazeChance = a.kind === 'chicken' ? 0.4 : 0.45;
    if (r < grazeChance) {
      b.mode = 'graze';
      b.timer = a.kind === 'chicken' ? 1.5 + Math.random() * 2.5 : 4 + Math.random() * 6;
    } else if (r < grazeChance + 0.38) {
      b.mode = 'walk';
      b.timer = 0;
      this.pickTarget(a, b, a.kind === 'chicken' ? 3 : 5);
    } else {
      b.mode = 'idle';
      b.timer = 2 + Math.random() * 4;
    }
  }

  private pickTarget(a: AnimalState, b: Brain, range: number): void {
    const r = ANIMALS[a.kind].radius;
    for (let i = 0; i < 10; i++) {
      const ang = Math.random() * Math.PI * 2;
      const d = 0.8 + Math.random() * range;
      const x = a.x + Math.cos(ang) * d;
      const z = a.z + Math.sin(ang) * d;
      if (this.inHome(a, x, z, r)) {
        b.tx = x;
        b.tz = z;
        return;
      }
    }
    // Stuck at an edge: head for somewhere in the middle of home.
    const spot = this.randomSpot(a);
    b.tx = spot.x;
    b.tz = spot.z;
  }

  /** Keeps animals from standing inside each other. */
  private separate(list: AnimalState[], dt: number): void {
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!;
      const ra = ANIMALS[a.kind].radius;
      for (let j = i + 1; j < list.length; j++) {
        const o = list[j]!;
        if ((a.kind === 'duck') !== (o.kind === 'duck')) continue;
        const min = ra + ANIMALS[o.kind].radius + 0.1;
        const dx = o.x - a.x;
        const dz = o.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const push = Math.min((min - d) * 0.5, dt * 2);
        const ux = dx / d;
        const uz = dz / d;
        if (this.inHome(a, a.x - ux * push, a.z - uz * push, ra)) {
          a.x -= ux * push;
          a.z -= uz * push;
        }
        const ro = ANIMALS[o.kind].radius;
        if (this.inHome(o, o.x + ux * push, o.z + uz * push, ro)) {
          o.x += ux * push;
          o.z += uz * push;
        }
      }
    }
  }

  private syncCollider(a: AnimalState): void {
    const def = ANIMALS[a.kind];
    if (!def.solid) return;
    const b = this.brains.get(a.id);
    if (!b) return;
    if (Math.abs(a.x - b.colX) < 0.05 && Math.abs(a.z - b.colZ) < 0.05) return;
    this.d.collision.remove(b.tag);
    this.d.collision.addCircle(a.x, a.z, def.radius * 0.85, b.tag);
    b.colX = a.x;
    b.colZ = a.z;
  }

  private call(a: AnimalState, dist: number): void {
    const { rx, rz } = this.d.rig.groundAxes();
    const dx = a.x - this.d.player.x;
    const dz = a.z - this.d.player.z;
    const len = Math.hypot(dx, dz) || 1;
    const pan = Math.max(-0.8, Math.min(0.8, ((dx * rx + dz * rz) / len) * 0.8));
    this.d.audio.play(ANIMALS[a.kind].sound, Math.max(0.15, 1 - dist / HEARING) * 0.7, pan);
  }

  // ---------------------------------------------------------------- interaction

  private hasFeed(): boolean {
    return countItem(this.d.inventory, FEED_ITEM) > 0;
  }

  /** What the player could do with each animal (and each laid egg) nearby. */
  private candidatesNear(px: number, pz: number, range: number): Candidate[] {
    const day = this.d.day();
    const feedOk = this.hasFeed();
    const out: Candidate[] = [];
    for (const a of this.state.animals.values()) {
      const def = ANIMALS[a.kind];
      if (def.lays && a.egg && Math.hypot(a.egg.x - px, a.egg.z - pz) < range)
        out.push({ animal: a, action: 'collect', x: a.egg.x, z: a.egg.z, atEgg: true });
      if (Math.hypot(a.x - px, a.z - pz) > range + def.radius) continue;
      let action = actionFor(a, day, feedOk);
      // Hens' and ducks' products are collected from the nest, not the bird.
      if (action === 'collect' && def.lays) {
        action = a.pettedDay !== day ? 'pet' : a.fedDay !== day && feedOk ? 'feed' : null;
      }
      out.push({ animal: a, action, x: a.x, z: a.z, atEgg: false });
    }
    return out;
  }

  private findTarget(): void {
    const p = this.d.player;
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    let best: Candidate | null = null;
    let bestScore = Infinity;
    for (const c of this.candidatesNear(p.x, p.z, 2.6)) {
      const def = ANIMALS[c.animal.kind];
      const reach = c.atEgg ? 1.5 : def.reach;
      const dx = c.x - p.x;
      const dz = c.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach) continue;
      const facing = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
      if (dist > 0.9 && facing < 0.1) continue;
      // Prefer things with something to do, then the nearest one ahead.
      const score = dist - facing * 0.6 + (c.action ? 0 : 3);
      if (score < bestScore) {
        best = c;
        bestScore = score;
      }
    }
    this.candidate = best;
    this.publishTarget();
  }

  private publishTarget(): void {
    const c = this.candidate;
    if (!c) {
      if (this.target.value) this.target.value = null;
      this.lastTargetKey = '';
      return;
    }
    const a = c.animal;
    const def = ANIMALS[a.kind];
    const key = `${a.id}|${c.action}|${c.atEgg}|${a.friendship}`;
    if (key === this.lastTargetKey) return;
    this.lastTargetKey = key;
    const verb =
      c.action === 'collect' ? def.collectVerb : c.action ? `${VERB[c.action]} ${a.name}` : a.name;
    this.target.value = {
      id: a.id,
      kind: a.kind,
      name: c.atEgg ? `${a.name}’s egg` : a.name,
      hearts: hearts(a),
      action: c.action,
      verb,
      icon: c.action === 'collect' ? def.product : c.action === 'feed' ? FEED_ITEM : null,
    };
  }

  /** There is something to do with an animal in front of the player. */
  get ready(): boolean {
    return this.candidate?.action != null;
  }

  /** The action button by an animal. */
  press(): void {
    const c = this.candidate;
    if (!c || !c.action) return;
    this.perform(c);
  }

  private perform(c: Candidate): void {
    const a = c.animal;
    const def = ANIMALS[a.kind];
    const day = this.d.day();
    const b = this.brains.get(a.id);
    this.d.player.faceToward(c.x, c.z);
    const y = c.atEgg ? this.d.collision.groundHeight(c.x, c.z) : (b?.y ?? 0);
    if (c.action === 'collect') {
      const res = collect(this.state, a.id, this.d.inventory, Math.random());
      if (!res.ok) {
        this.d.audio.play('deny');
        this.d.say(res.reason === 'bag-full' ? 'Your satchel is full' : 'Nothing to collect yet');
        return;
      }
      this.d.model.playAction('gather', 0.55, 0.3, null);
      this.d.audio.play('collect');
      if (!c.atEgg) this.d.audio.play(def.sound, 0.6);
      const kind =
        a.kind === 'sheep' ? 'wool' : a.kind === 'chicken' || a.kind === 'duck' ? 'feathers' : null;
      if (kind) this.d.particles.emit(kind, c.x, y + (c.atEgg ? 0.3 : 0.9), c.z, 10);
      this.d.showPickups(c.x, y + (c.atEgg ? 0.6 : MARKER_Y[a.kind]), c.z, [
        { item: res.item, qty: res.qty },
      ]);
      if (res.bonus)
        this.d.say(`${a.name} loves you — a double ${res.item === 'wool' ? 'fleece' : 'helping'}!`);
      this.d.inventoryChanged();
      this.d.onEvent?.({ type: 'collect', kind: a.kind, item: res.item, qty: res.qty });
    } else if (c.action === 'pet') {
      if (!pet(this.state, a.id, day)) return;
      this.d.model.playAction('gather', 0.5, 0.3, null);
      this.d.audio.play('heart');
      this.d.audio.play(def.sound, 0.7);
      this.d.particles.emit('hearts', a.x, y + MARKER_Y[a.kind] * 0.8, a.z, 5);
      this.d.say(`${a.name} ${heartText(hearts(a))}`);
      this.d.onEvent?.({ type: 'pet', kind: a.kind });
    } else {
      if (!feed(this.state, a.id, day, this.d.inventory)) return;
      this.d.model.playAction('gather', 0.5, 0.3, null);
      this.d.audio.play('feed');
      this.d.particles.emit('hearts', a.x, y + MARKER_Y[a.kind] * 0.8, a.z, 3);
      this.d.say(`${a.name} munches the wheat ${heartText(hearts(a))}`);
      this.d.inventoryChanged();
      this.d.onEvent?.({ type: 'feed', kind: a.kind });
    }
    // A petted or fed animal stops to enjoy it.
    if (b && !c.atEgg) {
      b.mode = 'idle';
      b.timer = 2.5;
    }
    this.changes++;
    this.lastTargetKey = '';
    this.findTarget();
  }

  /**
   * A tap on the scene: an animal or an egg walks the player there and acts on arrival.
   * Returns true if handled.
   */
  handleTap(raycaster: Raycaster, ground: Vector3 | null): boolean {
    const p = this.d.player;
    let hitId = this.view.pick(raycaster);
    let egg = false;
    if (hitId === null && ground) {
      // An egg on the ground (small: generous tap radius).
      let bestD = 0.75;
      for (const a of this.state.animals.values()) {
        if (!a.egg) continue;
        const d = Math.hypot(a.egg.x - ground.x, a.egg.z - ground.z);
        if (d < bestD) {
          bestD = d;
          hitId = a.id;
          egg = true;
        }
      }
    }
    if (hitId === null) return false;
    const a = this.state.animals.get(hitId);
    if (!a) return false;
    if (Math.hypot(a.x - p.x, a.z - p.z) > 40) return false;
    if (a.kind === 'duck' && !egg) {
      // Ducks are out on the water: say hello from the shore.
      this.d.audio.play('quack', 0.8);
      this.d.say(`${a.name} the duck ${heartText(hearts(a))}`);
      return true;
    }
    this.auto = { id: a.id, egg };
    const tx = egg && a.egg ? a.egg.x : a.x;
    const tz = egg && a.egg ? a.egg.z : a.z;
    this.d.audio.play('select', 0.5);
    if (!this.tryAuto()) {
      // Walk to just short of it.
      const dx = tx - p.x;
      const dz = tz - p.z;
      const d = Math.hypot(dx, dz) || 1;
      const stop = egg ? 0.7 : ANIMALS[a.kind].radius + 0.75;
      p.moveTo(tx - (dx / d) * stop, tz - (dz / d) * stop);
    }
    return true;
  }

  clearAuto(): void {
    this.auto = null;
  }

  private tryAuto(): boolean {
    const auto = this.auto;
    if (!auto) return false;
    const a = this.state.animals.get(auto.id);
    if (!a || (auto.egg && !a.egg)) {
      this.auto = null;
      return false;
    }
    const p = this.d.player;
    const tx = auto.egg && a.egg ? a.egg.x : a.x;
    const tz = auto.egg && a.egg ? a.egg.z : a.z;
    const reach = auto.egg ? 1.4 : ANIMALS[a.kind].reach;
    if (Math.hypot(tx - p.x, tz - p.z) > reach) return false;
    this.auto = null;
    p.cancelMoveTo();
    const c = this.candidatesNear(p.x, p.z, 3).find(
      (k) => k.animal.id === a.id && k.atEgg === auto.egg,
    );
    if (c?.action) this.perform(c);
    else {
      this.d.player.faceToward(tx, tz);
      this.d.say(`${a.name} ${heartText(hearts(a))}`);
    }
    return true;
  }

  private stepAuto(): void {
    if (!this.auto) return;
    if (this.tryAuto()) return;
    const a = this.state.animals.get(this.auto.id);
    if (!this.d.player.moveTarget || !a) {
      this.auto = null;
      return;
    }
    // Animals wander: keep heading to where it is now.
    if (!this.auto.egg) {
      const p = this.d.player;
      const dx = a.x - p.x;
      const dz = a.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      const stop = ANIMALS[a.kind].radius + 0.75;
      const t = this.d.player.moveTarget;
      const nx = a.x - (dx / d) * stop;
      const nz = a.z - (dz / d) * stop;
      if (Math.hypot(t.x - nx, t.z - nz) > 0.6) p.moveTo(nx, nz);
    }
  }

  // ---------------------------------------------------------------- rendering

  update(time: number): void {
    this.poses.length = 0;
    this.eggs.length = 0;
    this.markers.length = 0;
    let mi = 0;
    const marker = (x: number, y: number, z: number) => {
      const v = this.markerPool[mi] ?? (this.markerPool[mi] = new Vector3());
      mi++;
      this.markers.push(v.set(x, y, z));
    };
    for (const a of this.state.animals.values()) {
      const b = this.brains.get(a.id);
      if (!b) continue;
      const def = ANIMALS[a.kind];
      const fleece =
        a.kind === 'sheep'
          ? a.ready
            ? 1
            : 0.5 + 0.5 * Math.min(1, a.produce / def.produceSeconds)
          : 1;
      const bob = a.kind === 'duck' ? Math.sin(time * 1.8 + a.id) * 0.025 : 0;
      this.poses.push({
        id: a.id,
        kind: a.kind,
        x: a.x,
        y: b.y + bob,
        z: a.z,
        yaw: a.yaw,
        walk: b.walk,
        phase: b.phase,
        head: b.head,
        headBob: b.headBob,
        tilt: b.tilt,
        tail: b.tail,
        fleece,
        tint: b.tint,
      });
      if (a.egg) {
        const gy = this.d.collision.groundHeight(a.egg.x, a.egg.z);
        this.eggs.push({ x: a.egg.x, y: gy, z: a.egg.z, duck: a.kind === 'duck' });
        marker(a.egg.x, gy + 0.75, a.egg.z);
      } else if (a.ready && !def.lays) marker(a.x, b.y + MARKER_Y[a.kind], a.z);
    }
    this.view.render(this.poses, this.eggs, this.markers, time);
  }

  serialize(): { animals: AnimalsSave } {
    return { animals: serializeAnimals(this.state) };
  }

  dispose(): void {
    this.view.dispose();
    this.d.scene.remove(this.props);
    this.props.geometry.dispose();
  }
}

function wrap(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function heartText(h: number): string {
  const full = Math.floor(h);
  return '♥'.repeat(full) + (h - full >= 0.5 ? '♡' : '') || '♡';
}
