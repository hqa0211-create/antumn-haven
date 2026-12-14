import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  type Material,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  Vector3,
} from 'three';
import { clamp } from '../../core/math';
import { FISH_IDS, type FishId } from '../../data/fish';
import type { WorldMaterials } from '../../render/materials';
import { sharedUniforms } from '../../render/materials';
import { RIVER_FISHING_SPOTS, WATER_LEVEL } from '../../world/layout/valley';
import { bobberGeometry, fishGeometry } from './fishing.models';
import {
  CAST_DURATION,
  CAST_RELEASE,
  type FishingPhase,
  LANDING_DURATION,
  REEL_IN_DURATION,
} from './FishingController';
import { markerAt, zoneCenter } from './fishing.system';

/**
 * Draws fishing: the line from the rod tip (a sagging curve while it waits, taut while
 * reeling), the bobber (bobbing, nibbled, pulled under, darting while the fish fights), ripple
 * rings, ambient ripples marking the river fishing spots, and the caught fish swinging out of
 * the water to the player. Everything is hidden while not fishing.
 */

const LINE_POINTS = 20;
const RIPPLES = 10;

interface Ripple {
  readonly mesh: Mesh;
  t: number;
  life: number;
  size: number;
}

/** Height of the animated water surface (matches the water shader's waves). */
export function waterSurface(x: number, z: number): number {
  const t = sharedUniforms.uTime.value;
  return WATER_LEVEL + Math.sin(x * 0.6 + t * 1.1) * 0.025 + Math.cos(z * 0.5 + t * 0.9) * 0.025;
}

export class FishingView {
  readonly group = new Group();
  private readonly line: Line;
  private readonly linePos: BufferAttribute;
  private readonly bobber: Mesh;
  private readonly fishMeshes = new Map<FishId, Mesh>();
  private readonly ripples: Ripple[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: Material[] = [];
  private time = 0;
  private dip = 0;
  private spotTimer = 0;
  /** Where the bobber was when reeling in or landing started. */
  private readonly from = new Vector3();
  private fromSet = false;
  private readonly bob = new Vector3();
  private readonly mid = new Vector3();
  private readonly p = new Vector3();

  constructor(worldMaterials: WorldMaterials) {
    this.group.name = 'fishing';
    const lineGeo = this.keep(new BufferGeometry());
    this.linePos = new BufferAttribute(new Float32Array(LINE_POINTS * 3), 3);
    lineGeo.setAttribute('position', this.linePos);
    const lineMat = new LineBasicMaterial({ color: 0xf6f0e2, transparent: true, opacity: 0.9 });
    this.materials.push(lineMat);
    this.line = new Line(lineGeo, lineMat);
    this.line.frustumCulled = false;
    this.line.visible = false;
    this.line.name = 'fishing-line';

    this.bobber = new Mesh(this.keep(bobberGeometry()), worldMaterials.flat);
    this.bobber.visible = false;
    this.bobber.name = 'bobber';

    const ringGeo = this.keep(new RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2));
    for (let i = 0; i < RIPPLES; i++) {
      const mat = new MeshBasicMaterial({
        color: 0xeaf7ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      this.materials.push(mat);
      const mesh = new Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.ripples.push({ mesh, t: 0, life: 1, size: 1 });
      this.group.add(mesh);
    }

    for (const id of FISH_IDS) {
      const mesh = new Mesh(this.keep(fishGeometry(id)), worldMaterials.flat);
      mesh.visible = false;
      mesh.castShadow = true;
      mesh.name = `fish-${id}`;
      this.fishMeshes.set(id, mesh);
      this.group.add(mesh);
    }
    this.group.add(this.line, this.bobber);
  }

  private keep<G extends BufferGeometry>(g: G): G {
    this.geometries.push(g);
    return g;
  }

  /** An expanding ring on the water. */
  ripple(x: number, z: number, size = 1, life = 1.1): void {
    const r = this.ripples.find((q) => !q.mesh.visible) ?? this.ripples[0]!;
    r.t = 0;
    r.life = life;
    r.size = size;
    r.mesh.position.set(x, WATER_LEVEL + 0.03, z);
    r.mesh.visible = true;
  }

  /** The bobber dips briefly (a nibble). */
  nibble(): void {
    this.dip = 0.3;
  }

  /** Per display frame. `tip` is the rod tip in world space; `player` the player's position. */
  update(dt: number, phase: FishingPhase, tip: Vector3, player: Vector3): void {
    this.time += dt;
    this.dip = Math.max(0, this.dip - dt);
    this.updateRipples(dt);
    this.ambient(dt, player);
    for (const m of this.fishMeshes.values()) m.visible = false;

    if (phase.kind === 'idle') {
      this.line.visible = this.bobber.visible = false;
      this.fromSet = false;
      return;
    }
    const target = phase.target;
    const bob = this.bob;
    let sag = 0.25;
    let showLine = true;

    switch (phase.kind) {
      case 'casting': {
        const flight = clamp((phase.t - CAST_RELEASE) / (CAST_DURATION - CAST_RELEASE), 0, 1);
        if (flight <= 0) {
          bob.copy(tip);
          showLine = false;
        } else {
          // A lob from the rod tip to the water.
          bob.lerpVectors(tip, this.p.set(target.x, WATER_LEVEL, target.z), flight);
          bob.y += Math.sin(Math.PI * flight) * 1.8;
          sag = 0.05;
        }
        break;
      }
      case 'waiting': {
        const dip = this.dip > 0 ? Math.sin((this.dip / 0.3) * Math.PI) * 0.06 : 0;
        bob.set(
          target.x,
          waterSurface(target.x, target.z) + Math.sin(this.time * 2.4) * 0.012 - dip,
          target.z,
        );
        sag = 0.35;
        break;
      }
      case 'bite': {
        // Pulled under, jerking.
        const j = Math.sin(this.time * 40) * 0.04;
        bob.set(target.x + j, waterSurface(target.x, target.z) - 0.12, target.z + j * 0.6);
        sag = 0.08;
        if (Math.random() < dt * 8) this.ripple(target.x, target.z, 0.5, 0.6);
        break;
      }
      case 'reeling': {
        // The fish darts side to side and comes closer with every good pull.
        const m = phase.meter;
        const pull = m.progress / m.pulls;
        const dx = player.x - target.x;
        const dz = player.z - target.z;
        const len = Math.hypot(dx, dz) || 1;
        const side = (markerAt(m) - zoneCenter(m)) * 1.4;
        const k = pull * 0.55;
        bob.set(
          target.x + dx * k + (-dz / len) * side,
          waterSurface(target.x, target.z) - 0.05,
          target.z + dz * k + (dx / len) * side,
        );
        sag = 0.01;
        if (Math.random() < dt * 4) this.ripple(bob.x, bob.z, 0.45, 0.7);
        break;
      }
      case 'landing': {
        // The fish swings out of the water toward the player, wriggling on the line.
        if (!this.fromSet) {
          this.from.set(target.x, WATER_LEVEL, target.z);
          this.fromSet = true;
        }
        const u = clamp(phase.t / (LANDING_DURATION * 0.75), 0, 1);
        const e = 1 - (1 - u) * (1 - u);
        const hold = this.p.set(player.x, player.y + 1.15, player.z);
        // Hang just in front of the player at the end.
        hold.x += (this.from.x - player.x) * 0.12;
        hold.z += (this.from.z - player.z) * 0.12;
        bob.lerpVectors(this.from, hold, e);
        bob.y += Math.sin(Math.PI * e) * 1.6;
        const fish = this.fishMeshes.get(phase.result.fish)!;
        // Shown larger than life so it reads from the game camera.
        const size = clamp((phase.result.size / 100) * 2, 0.45, 1.8);
        fish.visible = true;
        fish.scale.setScalar(size);
        fish.position.copy(bob);
        fish.position.y -= size * 0.5;
        // Nose down, swinging and flapping.
        fish.rotation.set(Math.PI / 2 - 0.2, this.time * 2, Math.sin(this.time * 22) * 0.45);
        sag = 0;
        break;
      }
      case 'reelIn': {
        if (!this.fromSet) {
          this.from.set(target.x, WATER_LEVEL, target.z);
          this.fromSet = true;
        }
        const u = clamp(phase.t / REEL_IN_DURATION, 0, 1);
        bob.lerpVectors(this.from, tip, u * u);
        bob.y += Math.sin(Math.PI * u) * 0.4;
        sag = 0.05 * (1 - u);
        break;
      }
    }
    if (phase.kind !== 'landing' && phase.kind !== 'reelIn') this.fromSet = false;

    this.bobber.visible = phase.kind !== 'landing';
    this.bobber.position.copy(bob);
    this.bobber.rotation.z = phase.kind === 'reeling' ? Math.sin(this.time * 18) * 0.5 : 0;
    this.line.visible = showLine;
    if (showLine) this.drawLine(tip, bob, sag);
  }

  /** A quadratic curve from the tip to the bobber, sagging by `sag` × length. */
  private drawLine(a: Vector3, b: Vector3, sag: number): void {
    const len = a.distanceTo(b);
    this.mid.lerpVectors(a, b, 0.5);
    this.mid.y -= len * sag;
    const arr = this.linePos.array as Float32Array;
    for (let i = 0; i < LINE_POINTS; i++) {
      const t = i / (LINE_POINTS - 1);
      const u = 1 - t;
      arr[i * 3] = u * u * a.x + 2 * u * t * this.mid.x + t * t * b.x;
      arr[i * 3 + 1] = u * u * a.y + 2 * u * t * this.mid.y + t * t * b.y;
      arr[i * 3 + 2] = u * u * a.z + 2 * u * t * this.mid.z + t * t * b.z;
    }
    this.linePos.needsUpdate = true;
  }

  private updateRipples(dt: number): void {
    for (const r of this.ripples) {
      if (!r.mesh.visible) continue;
      r.t += dt;
      const u = r.t / r.life;
      if (u >= 1) {
        r.mesh.visible = false;
        continue;
      }
      r.mesh.scale.setScalar(r.size * (0.15 + u * 0.85));
      (r.mesh.material as MeshBasicMaterial).opacity = 0.7 * (1 - u) * (1 - u);
    }
  }

  /** Soft rings at the river fishing spots (where the fish are) when the player is near. */
  private ambient(dt: number, player: Vector3): void {
    this.spotTimer -= dt;
    if (this.spotTimer > 0) return;
    this.spotTimer = 0.9;
    for (const s of RIVER_FISHING_SPOTS) {
      if (Math.hypot(s.x - player.x, s.z - player.z) > 35) continue;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.2;
      this.ripple(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, 0.55 + Math.random() * 0.3, 1.4);
    }
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
