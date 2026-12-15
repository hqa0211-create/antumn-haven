import {
  type BufferGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  type Raycaster,
  type Scene,
  Vector3,
} from 'three';
import { ANIMAL_KINDS, type AnimalKind } from '../../data/animals';
import type { WorldMaterials } from '../../render/materials';
import { type AnimalModel, animalModel, eggGeometry, readyMarkerGeometry } from './animals.models';

/** How one animal should be drawn this frame (computed by the feature). */
export interface AnimalPose {
  readonly id: number;
  readonly kind: AnimalKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  /** 0 standing .. 1 walking (blends the leg swing). */
  readonly walk: number;
  /** Stride phase (radians). */
  readonly phase: number;
  /** Head pitch: + looks down (grazing, pecking). */
  readonly head: number;
  /** Head nod forward/back (chickens bob their heads as they walk). */
  readonly headBob: number;
  /** Whole-body pitch (a duck tipping up to dabble). */
  readonly tilt: number;
  readonly tail: number;
  /** Fleece size (sheep): 1 = full, smaller after shearing. */
  readonly fleece: number;
  /** Body tint (chicken breeds, etc). */
  readonly tint: Color;
}

export interface EggPose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly duck: boolean;
}

const CAPACITY = 24;
const m = new Matrix4();
const base = new Matrix4();
const local = new Matrix4();
const q = new Quaternion();
const e = new Euler();
const v = new Vector3();
const one = new Vector3(1, 1, 1);
const scl = new Vector3();
const WHITE = new Color(0xffffff);
const BROWN_EGG = new Color(0xd9a46c);
const BLUE_EGG = new Color(0xcfe4e0);

class KindMeshes {
  readonly body: InstancedMesh;
  readonly head: InstancedMesh;
  readonly legs: InstancedMesh | null;
  readonly tail: InstancedMesh | null;
  readonly fleece: InstancedMesh | null;
  /** Instance index → animal id (for picking). */
  ids: number[] = [];

  constructor(
    readonly model: AnimalModel,
    material: Material,
    scene: Scene,
  ) {
    const make = (geo: BufferGeometry, count: number) => {
      const mesh = new InstancedMesh(geo, material, count);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    };
    this.body = make(model.body, CAPACITY);
    this.body.setColorAt(0, WHITE);
    this.head = make(model.head, CAPACITY);
    this.legs = model.leg ? make(model.leg, CAPACITY * model.legPivots.length) : null;
    this.tail = model.tail ? make(model.tail, CAPACITY) : null;
    this.fleece = model.fleece ? make(model.fleece, CAPACITY) : null;
  }

  meshes(): InstancedMesh[] {
    return [this.body, this.head, this.legs, this.tail, this.fleece].filter(
      (x): x is InstancedMesh => x !== null,
    );
  }
}

/**
 * Draws the farm animals: one instanced mesh per animal part per kind (about a dozen draw
 * calls for any number of animals), plus laid eggs and the little golden markers over animals
 * with something ready.
 */
export class AnimalsView {
  private readonly kinds = new Map<AnimalKind, KindMeshes>();
  private readonly eggs: InstancedMesh;
  private readonly markers: InstancedMesh;
  private readonly geometries: BufferGeometry[] = [];

  constructor(
    private readonly scene: Scene,
    materials: WorldMaterials,
  ) {
    for (const kind of ANIMAL_KINDS) {
      const model = animalModel(kind);
      this.geometries.push(
        ...[model.body, model.head, model.leg, model.tail, model.fleece].filter(
          (g): g is BufferGeometry => g !== null,
        ),
      );
      this.kinds.set(kind, new KindMeshes(model, materials.flat, scene));
    }
    const egg = eggGeometry();
    const marker = readyMarkerGeometry();
    this.geometries.push(egg, marker);
    this.eggs = new InstancedMesh(egg, materials.smooth, 32);
    this.eggs.instanceMatrix.setUsage(DynamicDrawUsage);
    this.eggs.castShadow = true;
    this.eggs.count = 0;
    this.eggs.frustumCulled = false;
    this.eggs.setColorAt(0, WHITE);
    this.markers = new InstancedMesh(marker, materials.glow, 32);
    this.markers.instanceMatrix.setUsage(DynamicDrawUsage);
    this.markers.count = 0;
    this.markers.frustumCulled = false;
    scene.add(this.eggs, this.markers);
  }

  render(
    poses: readonly AnimalPose[],
    eggs: readonly EggPose[],
    markers: readonly Vector3[],
    time: number,
  ): void {
    const counts = new Map<AnimalKind, number>();
    for (const k of this.kinds.values()) k.ids = [];
    for (const p of poses) {
      const k = this.kinds.get(p.kind)!;
      const i = counts.get(p.kind) ?? 0;
      if (i >= CAPACITY) continue;
      counts.set(p.kind, i + 1);
      k.ids[i] = p.id;
      const md = k.model;
      // Bob a little with each step.
      const bob = Math.abs(Math.sin(p.phase)) * 0.03 * p.walk * (p.kind === 'cow' ? 1.6 : 1);
      e.set(p.tilt, p.yaw, 0, 'YXZ');
      q.setFromEuler(e);
      base.compose(v.set(p.x, p.y + bob, p.z), q, one);
      k.body.setMatrixAt(i, base);
      k.body.setColorAt(i, p.tint);
      if (k.fleece) {
        // Fleece grows from its centre.
        local.compose(v.set(0, 0.68 * (1 - p.fleece), 0), q.identity(), scl.setScalar(p.fleece));
        k.fleece.setMatrixAt(i, m.multiplyMatrices(base, local));
      }
      // Head: around the neck, nodding down to graze and bobbing as it walks.
      const [hx, hy, hz] = md.headPivot;
      e.set(p.head, Math.sin(time * 0.7 + p.id) * 0.15 * (1 - p.walk), 0);
      q.setFromEuler(e);
      local.compose(v.set(hx, hy, hz + p.headBob), q, one);
      k.head.setMatrixAt(i, m.multiplyMatrices(base, local));
      if (k.legs) {
        const n = md.legPivots.length;
        md.legPivots.forEach(([lx, ly, lz], j) => {
          // Diagonal pairs move together (legs listed so that pairs alternate).
          const swing = Math.sin(p.phase + (j % 2) * Math.PI) * 0.55 * p.walk;
          e.set(swing, 0, 0);
          q.setFromEuler(e);
          local.compose(v.set(lx, ly, lz), q, one);
          k.legs!.setMatrixAt(i * n + j, m.multiplyMatrices(base, local));
        });
      }
      if (k.tail) {
        const [tx, ty, tz] = md.tailPivot;
        e.set(0.25, 0, p.tail);
        q.setFromEuler(e);
        local.compose(v.set(tx, ty, tz), q, one);
        k.tail.setMatrixAt(i, m.multiplyMatrices(base, local));
      }
    }
    for (const [kind, k] of this.kinds) {
      const n = counts.get(kind) ?? 0;
      k.body.count = n;
      k.head.count = n;
      if (k.legs) k.legs.count = n * k.model.legPivots.length;
      if (k.tail) k.tail.count = n;
      if (k.fleece) k.fleece.count = n;
      for (const mesh of k.meshes()) mesh.instanceMatrix.needsUpdate = true;
      if (k.body.instanceColor) k.body.instanceColor.needsUpdate = true;
    }

    let ei = 0;
    for (const egg of eggs) {
      if (ei >= 32) break;
      m.compose(v.set(egg.x, egg.y, egg.z), q.identity(), one);
      this.eggs.setMatrixAt(ei, m);
      this.eggs.setColorAt(ei, egg.duck ? BLUE_EGG : BROWN_EGG);
      ei++;
    }
    this.eggs.count = ei;
    this.eggs.instanceMatrix.needsUpdate = true;
    if (this.eggs.instanceColor) this.eggs.instanceColor.needsUpdate = true;

    let mi = 0;
    for (const mk of markers) {
      if (mi >= 32) break;
      e.set(Math.PI, time * 1.6 + mi, 0);
      q.setFromEuler(e);
      m.compose(v.set(mk.x, mk.y + Math.sin(time * 2.4 + mi) * 0.08, mk.z), q, one);
      this.markers.setMatrixAt(mi, m);
      mi++;
    }
    this.markers.count = mi;
    this.markers.instanceMatrix.needsUpdate = true;
  }

  /** The animal under a ray (bodies and heads), if any. */
  pick(raycaster: Raycaster): number | null {
    let best: { id: number; d: number } | null = null;
    for (const k of this.kinds.values()) {
      for (const mesh of [k.body, k.head, k.fleece]) {
        if (!mesh || mesh.count === 0) continue;
        const hits = raycaster.intersectObject(mesh, false);
        const h = hits[0];
        if (h && h.instanceId !== undefined && (!best || h.distance < best.d)) {
          const id = k.ids[h.instanceId];
          if (id !== undefined) best = { id, d: h.distance };
        }
      }
    }
    return best?.id ?? null;
  }

  dispose(): void {
    for (const k of this.kinds.values()) for (const mesh of k.meshes()) this.scene.remove(mesh);
    this.scene.remove(this.eggs, this.markers);
    for (const g of this.geometries) g.dispose();
  }
}
