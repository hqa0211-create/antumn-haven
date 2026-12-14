import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';

/**
 * Small pooled particle system for feedback effects: wood chips, leaves, stone grit, dust,
 * berries and sparkles. Simulated on the CPU (at most a couple of hundred little boxes), drawn
 * as one InstancedMesh, so a burst costs one draw call.
 */

export type BurstKind =
  | 'chips'
  | 'leaves'
  | 'grit'
  | 'dust'
  | 'berries'
  | 'sparkle'
  | 'twigs'
  | 'soil'
  | 'water'
  | 'seeds'
  | 'splash'
  | 'hearts'
  | 'feathers'
  | 'wool';

interface Style {
  readonly size: readonly [number, number, number];
  readonly colors: readonly number[];
  readonly speed: readonly [number, number];
  readonly up: readonly [number, number];
  readonly gravity: number;
  readonly drag: number;
  readonly life: readonly [number, number];
  readonly spin: number;
  /** Leaves flutter sideways as they fall. */
  readonly flutter: number;
}

const STYLES: Readonly<Record<BurstKind, Style>> = {
  chips: {
    size: [0.11, 0.04, 0.07],
    colors: [0xe9c48a, 0xd9a764, 0xb47a43, 0x7a5236],
    speed: [1.2, 3.2],
    up: [1.6, 3.4],
    gravity: 11,
    drag: 0.6,
    life: [0.7, 1.3],
    spin: 14,
    flutter: 0,
  },
  leaves: {
    size: [0.15, 0.014, 0.11],
    colors: [0xf39a3a, 0xe0612b, 0xf4c34a, 0xc23f22],
    speed: [0.6, 2.2],
    up: [0.8, 2.4],
    gravity: 2.4,
    drag: 2.2,
    life: [1.6, 2.6],
    spin: 6,
    flutter: 1.4,
  },
  grit: {
    size: [0.085, 0.07, 0.08],
    colors: [0x8d857a, 0xb3a796, 0x6f675e, 0xcfc4b2],
    speed: [1.4, 3.4],
    up: [1.4, 3.2],
    gravity: 13,
    drag: 0.4,
    life: [0.6, 1.1],
    spin: 12,
    flutter: 0,
  },
  dust: {
    size: [0.26, 0.2, 0.26],
    colors: [0xe8d3ae, 0xd9c29a, 0xf0e2c4],
    speed: [0.4, 1.4],
    up: [0.3, 0.9],
    gravity: -0.4,
    drag: 2.5,
    life: [0.7, 1.2],
    spin: 2,
    flutter: 0,
  },
  berries: {
    size: [0.07, 0.07, 0.07],
    colors: [0xc4243a, 0x9b1d3c, 0x5a2a6a],
    speed: [0.6, 1.6],
    up: [1.6, 2.6],
    gravity: 10,
    drag: 0.5,
    life: [0.5, 0.8],
    spin: 8,
    flutter: 0,
  },
  hearts: {
    size: [0.09, 0.09, 0.03],
    colors: [0xff6f91, 0xff8fa6, 0xf0485f],
    speed: [0.2, 0.6],
    up: [1.0, 1.6],
    gravity: -0.8,
    drag: 1.8,
    life: [0.9, 1.4],
    spin: 2,
    flutter: 0.6,
  },
  feathers: {
    size: [0.09, 0.012, 0.05],
    colors: [0xf6f1e6, 0xe8dfcf, 0xd9cdb8],
    speed: [0.5, 1.6],
    up: [0.8, 1.8],
    gravity: 2.2,
    drag: 2.4,
    life: [0.9, 1.6],
    spin: 6,
    flutter: 1.2,
  },
  wool: {
    size: [0.12, 0.09, 0.1],
    colors: [0xf4ecdc, 0xe9dcc4, 0xfaf5ea],
    speed: [0.6, 1.6],
    up: [0.8, 1.6],
    gravity: 3,
    drag: 2,
    life: [0.8, 1.3],
    spin: 4,
    flutter: 0.8,
  },
  sparkle: {
    size: [0.06, 0.06, 0.06],
    colors: [0xfff1b8, 0xffd56a, 0xffffff],
    speed: [0.3, 1.0],
    up: [1.2, 2.2],
    gravity: -0.5,
    drag: 1.5,
    life: [0.5, 0.9],
    spin: 9,
    flutter: 0,
  },
  soil: {
    size: [0.09, 0.07, 0.09],
    colors: [0x6b4426, 0x7b5030, 0x5a3820, 0x8a6040],
    speed: [0.6, 1.8],
    up: [1.6, 2.8],
    gravity: 12,
    drag: 0.5,
    life: [0.5, 0.9],
    spin: 9,
    flutter: 0,
  },
  water: {
    size: [0.045, 0.07, 0.045],
    colors: [0x9fd4ef, 0xc8ecfa, 0x6fb7e0],
    speed: [0.2, 0.7],
    up: [-0.6, 0.4],
    gravity: 9,
    drag: 0.4,
    life: [0.35, 0.6],
    spin: 0,
    flutter: 0,
  },
  splash: {
    size: [0.07, 0.09, 0.07],
    colors: [0xe8f7ff, 0xbfe6f7, 0x8fcbe8, 0xffffff],
    speed: [0.5, 1.8],
    up: [2.0, 3.6],
    gravity: 11,
    drag: 0.4,
    life: [0.45, 0.8],
    spin: 4,
    flutter: 0,
  },
  seeds: {
    size: [0.04, 0.03, 0.05],
    colors: [0xe8d3ae, 0xc9a682, 0xf0e2c4],
    speed: [0.2, 0.6],
    up: [0.6, 1.2],
    gravity: 9,
    drag: 0.6,
    life: [0.4, 0.7],
    spin: 8,
    flutter: 0,
  },
  twigs: {
    size: [0.2, 0.03, 0.03],
    colors: [0x7a5236, 0x6b4630, 0x8a6040],
    speed: [0.8, 2.0],
    up: [1.4, 2.6],
    gravity: 10,
    drag: 0.6,
    life: [0.7, 1.1],
    spin: 10,
    flutter: 0,
  },
};

interface P {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
  spin: number;
  age: number;
  life: number;
  ground: number;
  style: Style;
  phase: number;
  color: number;
}

const MAX = 240;
const m = new Matrix4();
const q = new Quaternion();
const e = new Euler();
const pos = new Vector3();
const scl = new Vector3();
const col = new Color();
const rand = (a: number, b: number): number => a + Math.random() * (b - a);

export class Particles {
  readonly mesh: InstancedMesh;
  private readonly pool: P[] = [];
  private readonly material = new MeshLambertMaterial({ color: 0xffffff });

  constructor(private readonly groundHeight: (x: number, z: number) => number) {
    this.mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), this.material, MAX);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'particles';
    this.mesh.setColorAt(0, col.set(0xffffff));
  }

  /**
   * Emits a burst at (x, y, z). `dir` (optional, horizontal) biases the spray, e.g. away from
   * the player's swing. `colors` overrides the style's palette (e.g. a tree's leaf tint).
   */
  emit(
    kind: BurstKind,
    x: number,
    y: number,
    z: number,
    count: number,
    dir?: { x: number; z: number },
    colors?: readonly number[],
    spread = 0.15,
  ): void {
    const style = STYLES[kind];
    const palette = colors?.length ? colors : style.colors;
    for (let i = 0; i < count; i++) {
      if (this.pool.length >= MAX) this.pool.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = rand(style.speed[0], style.speed[1]);
      let vx = Math.cos(a) * sp;
      let vz = Math.sin(a) * sp;
      if (dir) {
        vx = vx * 0.55 + dir.x * sp * 0.9;
        vz = vz * 0.55 + dir.z * sp * 0.9;
      }
      const px = x + rand(-spread, spread);
      const pz = z + rand(-spread, spread);
      const k = rand(0.7, 1.3);
      const p: P = {
        x: px,
        y: y + rand(-spread, spread),
        z: pz,
        vx,
        vy: rand(style.up[0], style.up[1]),
        vz,
        rx: Math.random() * 6,
        ry: Math.random() * 6,
        rz: Math.random() * 6,
        sx: style.size[0] * k,
        sy: style.size[1] * k,
        sz: style.size[2] * k,
        spin: style.spin * rand(0.5, 1),
        age: 0,
        life: rand(style.life[0], style.life[1]),
        ground: this.groundHeight(px, pz),
        style,
        phase: Math.random() * 6,
        color: palette[i % palette.length]!,
      };
      this.pool.push(p);
    }
  }

  update(dt: number): void {
    const pool = this.pool;
    let w = 0;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i]!;
      p.age += dt;
      if (p.age >= p.life) continue;
      const s = p.style;
      const drag = Math.exp(-s.drag * dt);
      p.vx *= drag;
      p.vz *= drag;
      p.vy = p.vy * (s.gravity > 0 && s.drag > 2 ? drag : 1) - s.gravity * dt;
      if (s.flutter) {
        p.vx += Math.sin(p.age * 5 + p.phase) * s.flutter * dt * 3;
        p.vz += Math.cos(p.age * 4 + p.phase) * s.flutter * dt * 3;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const floor = p.ground + p.sy * 0.5;
      if (p.y < floor) {
        p.y = floor;
        p.vy = Math.abs(p.vy) > 1 ? -p.vy * 0.28 : 0;
        p.vx *= 0.55;
        p.vz *= 0.55;
        p.spin *= 0.5;
      }
      p.rx += p.spin * dt;
      p.rz += p.spin * 0.7 * dt;
      const fade = Math.min(1, (p.life - p.age) / (p.life * 0.3));
      pool[w++] = p;
      pos.set(p.x, p.y, p.z);
      q.setFromEuler(e.set(p.rx, p.ry, p.rz));
      scl.set(p.sx * fade, p.sy * fade, p.sz * fade);
      this.mesh.setMatrixAt(w - 1, m.compose(pos, q, scl));
      this.mesh.setColorAt(w - 1, col.setHex(p.color));
    }
    pool.length = w;
    this.mesh.count = w;
    if (w > 0) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.mesh.dispose();
  }
}
