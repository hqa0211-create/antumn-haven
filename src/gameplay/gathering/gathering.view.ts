import {
  type BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
import { clamp } from '../../core/math';
import type { WorldMaterials } from '../../render/materials';
import type { Particles } from '../../world/effects/Particles';
import type { Instance, TreeInstance } from '../../world/scatter';
import type { InstanceRef } from '../../world/vegetation/instancing';
import type { Vegetation } from '../../world/vegetation/Vegetation';
import type { GatheringState } from './gathering.state';
import {
  berryClusterGeometry,
  branchGeometry,
  stumpGeometry,
  TRUNK_RADIUS,
} from './gathering.models';
import type { GatherNode } from './nodes';

/**
 * Everything you see of gathering: trees shaking and falling, stumps, rocks cracking smaller,
 * berries and branches being picked, things growing back, chips and leaves flying, and the
 * ring under the current target.
 */

const LEAF_COLORS: Readonly<Record<TreeInstance['species'], number[]>> = {
  maple: [0xe0612b, 0xc23f22, 0xf39a3a, 0xf4c34a],
  oak: [0xd97a2a, 0xf0a93a, 0xb8561f, 0xf4bb4a],
  birch: [0xf4d34a, 0xfbe27a, 0xd9a520, 0xf8c840],
  pine: [0x3c6a3e, 0x56804c, 0x7a5236, 0x2f5233],
};

type Anim =
  | { kind: 'shake'; node: GatherNode; t: number; ax: number; az: number; strength: number }
  | { kind: 'shrink'; node: GatherNode; t: number; from: number; to: number; dur: number }
  | { kind: 'pop-out'; node: GatherNode; t: number }
  | { kind: 'grow'; node: GatherNode; t: number };

interface Faller {
  readonly node: GatherNode;
  readonly mesh: InstancedMesh;
  readonly axis: Vector3;
  t: number;
  landed: boolean;
}

const FALL_TIME = 1.15;
const FALL_ANGLE = Math.PI / 2 - 0.08;

const m = new Matrix4();
const qa = new Quaternion();
const qb = new Quaternion();
const vp = new Vector3();
const vs = new Vector3();
const up = new Vector3(0, 1, 0);
const axis = new Vector3();
const tmpColor = new Color();
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

const easeOutBack = (t: number): number => {
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

export interface GatheringViewHooks {
  /** A felled tree hits the ground (thud, camera shake). */
  readonly onTreeLanded?: (node: GatherNode, x: number, z: number) => void;
}

export class GatheringView {
  readonly group = new Group();
  private readonly stumps: InstancedMesh;
  private readonly berries: InstancedMesh;
  private readonly branches: InstancedMesh;
  private readonly ring: Mesh;
  private readonly stumpIndex = new Map<string, number>();
  private readonly berryIndex = new Map<string, number>();
  private readonly branchIndex = new Map<string, number>();
  private readonly anims = new Map<string, Anim>();
  private readonly fallers: Faller[] = [];
  /** Visual scale of partly mined rocks. */
  private readonly rockScale = new Map<string, number>();
  private readonly geometries: BufferGeometry[] = [];
  private time = 0;

  constructor(
    nodes: readonly GatherNode[],
    private readonly vegetation: Vegetation,
    materials: WorldMaterials,
    private readonly particles: Particles,
    private readonly hooks: GatheringViewHooks = {},
  ) {
    this.group.name = 'gathering';
    const trees = nodes.filter((n) => n.kind === 'tree');
    const bushes = nodes.filter((n) => n.kind === 'berryBush');
    const branches = nodes.filter((n) => n.kind === 'branch');

    const stumpGeo = this.keep(stumpGeometry());
    this.stumps = new InstancedMesh(stumpGeo, materials.flat, Math.max(trees.length, 1));
    this.stumps.count = 0;
    this.stumps.castShadow = true;
    this.stumps.receiveShadow = true;
    this.stumps.frustumCulled = false; // grows as trees fall; few triangles
    this.stumps.name = 'stumps';

    this.berries = this.instancedFor(
      berryClusterGeometry(),
      materials.smooth,
      bushes,
      this.berryIndex,
    );
    this.berries.name = 'berries';
    this.branches = this.instancedFor(branchGeometry(), materials.flat, branches, this.branchIndex);
    this.branches.name = 'branches';
    this.branches.castShadow = true;

    this.ring = new Mesh(
      this.keep(new RingGeometry(0.86, 1, 32).rotateX(-Math.PI / 2)),
      new MeshBasicMaterial({
        color: 0xfff1d0,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      }),
    );
    this.ring.visible = false;
    this.ring.renderOrder = 2;
    this.group.add(this.stumps, this.berries, this.branches, this.ring);
  }

  private keep<G extends BufferGeometry>(g: G): G {
    this.geometries.push(g);
    return g;
  }

  private instancedFor(
    geo: BufferGeometry,
    material: Material,
    nodes: readonly GatherNode[],
    index: Map<string, number>,
  ): InstancedMesh {
    const mesh = new InstancedMesh(this.keep(geo), material, Math.max(nodes.length, 1));
    mesh.count = nodes.length;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    nodes.forEach((n, i) => {
      index.set(n.id, i);
      mesh.setMatrixAt(i, compose(n.source, 1, 0, null, 0));
    });
    mesh.receiveShadow = true;
    if (nodes.length) mesh.computeBoundingSphere();
    return mesh;
  }

  /** Applies loaded state without animations (stumps in place, picked things hidden). */
  applyState(state: GatheringState, byId: ReadonlyMap<string, GatherNode>): void {
    for (const [id, s] of state.nodes) {
      const node = byId.get(id);
      if (!node) continue;
      if (s.hp === 0) {
        this.setNodeMatrix(node, HIDDEN);
        if (node.kind === 'tree') this.addStump(node);
      } else if (node.kind === 'rock') {
        this.rockScale.set(id, rockVisualScale(s.hp, node.maxHp));
        this.setNodeMatrix(node, compose(node.source, this.rockScale.get(id)!, 0, null, 0));
      }
    }
  }

  /** The tool connected with `node` (swung from `from`): shake, crack, fell or pick it. */
  impact(node: GatherNode, hp: number, depleted: boolean, from: { x: number; z: number }): void {
    const dx = node.x - from.x;
    const dz = node.z - from.z;
    const d = Math.hypot(dx, dz) || 1;
    const dir = { x: dx / d, z: dz / d };
    const back = { x: -dir.x, z: -dir.z };
    const src = node.source;
    const hitX = node.x - dir.x * node.radius;
    const hitZ = node.z - dir.z * node.radius;

    switch (node.kind) {
      case 'tree': {
        const tree = src as TreeInstance;
        const leaves = LEAF_COLORS[tree.species];
        this.particles.emit('chips', hitX, src.y + 0.55, hitZ, depleted ? 12 : 7, back);
        this.particles.emit(
          'leaves',
          node.x,
          src.y + 3.2 * src.scale,
          node.z,
          depleted ? 10 : 5,
          undefined,
          leaves,
          1.2,
        );
        if (depleted) {
          this.fell(node, dir);
        } else {
          this.anims.set(node.id, {
            kind: 'shake',
            node,
            t: 0,
            ax: dir.z,
            az: -dir.x,
            strength: 0.045 + 0.02 * (node.maxHp - hp),
          });
        }
        break;
      }
      case 'rock': {
        this.particles.emit('grit', hitX, src.y + 0.45 * src.scale, hitZ, depleted ? 14 : 7, back);
        const from = this.rockScale.get(node.id) ?? 1;
        if (depleted) {
          this.particles.emit('dust', node.x, src.y + 0.3, node.z, 6, undefined, undefined, 0.4);
          this.rockScale.delete(node.id);
          this.anims.set(node.id, { kind: 'shrink', node, t: 0, from, to: 0, dur: 0.22 });
        } else {
          const to = rockVisualScale(hp, node.maxHp);
          this.rockScale.set(node.id, to);
          this.anims.set(node.id, { kind: 'shrink', node, t: 0, from, to, dur: 0.3 });
        }
        break;
      }
      case 'berryBush':
        this.particles.emit('berries', node.x, src.y + 0.9 * src.scale, node.z, 6, back);
        this.particles.emit('sparkle', node.x, src.y + 1.0 * src.scale, node.z, 5);
        this.anims.set(node.id, { kind: 'pop-out', node, t: 0 });
        break;
      case 'branch':
        this.particles.emit('twigs', node.x, src.y + 0.1, node.z, 4);
        this.particles.emit('sparkle', node.x, src.y + 0.3, node.z, 5);
        this.anims.set(node.id, { kind: 'pop-out', node, t: 0 });
        break;
    }
  }

  /** A used-up node comes back: grows in with a little bounce. */
  respawn(node: GatherNode): void {
    this.rockScale.delete(node.id);
    this.anims.set(node.id, { kind: 'grow', node, t: 0 });
    this.particles.emit('sparkle', node.x, node.y + 0.4, node.z, 6, undefined, undefined, 0.5);
  }

  /** Ring under the node the action button would work (null hides it). */
  highlight(node: GatherNode | null, canWork: boolean): void {
    this.ring.visible = node !== null;
    if (!node) return;
    const r = node.radius + 0.28;
    this.ring.position.set(node.x, node.y + 0.06, node.z);
    this.ring.scale.setScalar(r * (1 + Math.sin(this.time * 5) * 0.05));
    (this.ring.material as MeshBasicMaterial).color.set(canWork ? 0xfff1d0 : 0xff9a8a);
  }

  update(dt: number): void {
    this.time += dt;
    for (const [id, a] of this.anims) {
      a.t += dt;
      const src = a.node.source;
      switch (a.kind) {
        case 'shake': {
          const done = a.t > 0.55;
          const angle = done ? 0 : a.strength * Math.exp(-6 * a.t) * Math.sin(a.t * 30);
          this.setNodeMatrix(a.node, compose(src, 1, 0, axis.set(a.ax, 0, a.az), angle));
          if (done) this.anims.delete(id);
          break;
        }
        case 'shrink': {
          const k = clamp(a.t / a.dur, 0, 1);
          // Squash on impact, then settle at the new size.
          const wobble = 1 - 0.1 * Math.sin(k * Math.PI);
          const s = (a.from + (a.to - a.from) * k) * wobble;
          this.setNodeMatrix(a.node, s <= 0.001 ? HIDDEN : compose(src, s, 0, null, 0));
          if (k >= 1) this.anims.delete(id);
          break;
        }
        case 'pop-out': {
          const k = clamp(a.t / 0.25, 0, 1);
          const s = 1 - k;
          this.setNodeMatrix(
            a.node,
            s <= 0.001 ? HIDDEN : compose(src, s * (1 + 0.25 * k), 0.25 * k, null, 0),
          );
          if (k >= 1) this.anims.delete(id);
          break;
        }
        case 'grow': {
          const k = clamp(a.t / 0.6, 0, 1);
          this.setNodeMatrix(a.node, compose(src, Math.max(easeOutBack(k), 0.001), 0, null, 0));
          if (k >= 1) this.anims.delete(id);
          break;
        }
      }
    }
    this.updateFallers(dt);
  }

  // ------------------------------------------------------------------ trees

  private fell(node: GatherNode, dir: { x: number; z: number }): void {
    this.anims.delete(node.id);
    const refs = this.vegetation.refsOf(node.source);
    const near = refs[0];
    this.setNodeMatrix(node, HIDDEN);
    this.addStump(node);
    if (!near) return;
    const mesh = new InstancedMesh(near.mesh.geometry, near.mesh.material, 1);
    if (near.mesh.instanceColor) {
      near.mesh.getColorAt(near.index, tmpColor);
      mesh.setColorAt(0, tmpColor);
    }
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.setMatrixAt(0, compose(node.source, 1, 0, null, 0));
    this.group.add(mesh);
    // Falls away from the player: rotate about the horizontal axis perpendicular to `dir`.
    this.fallers.push({ node, mesh, axis: new Vector3(dir.z, 0, -dir.x), t: 0, landed: false });
  }

  private updateFallers(dt: number): void {
    for (let i = this.fallers.length - 1; i >= 0; i--) {
      const f = this.fallers[i]!;
      f.t += dt;
      const src = f.node.source;
      let angle: number;
      let sink = 0;
      let scale = 1;
      if (f.t < FALL_TIME) {
        // Slow start, accelerating fall.
        angle = Math.pow(f.t / FALL_TIME, 2.4) * FALL_ANGLE;
      } else {
        const u = f.t - FALL_TIME;
        angle = FALL_ANGLE - 0.07 * Math.exp(-7 * u) * Math.abs(Math.sin(u * 13));
        if (!f.landed) {
          f.landed = true;
          this.land(f);
        }
        if (u > 0.9) {
          const k = clamp((u - 0.9) / 0.7, 0, 1);
          scale = 1 - k;
          sink = -0.6 * k;
          if (k >= 1) {
            this.group.remove(f.mesh);
            f.mesh.dispose();
            this.fallers.splice(i, 1);
            continue;
          }
        }
      }
      f.mesh.setMatrixAt(0, compose(src, scale, sink, f.axis, angle));
      f.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private land(f: Faller): void {
    const src = f.node.source as TreeInstance;
    // Where the crown lands: along the fall direction (perpendicular to the axis).
    const dx = -f.axis.z;
    const dz = f.axis.x;
    const leaves = LEAF_COLORS[src.species];
    for (const k of [1.6, 2.6, 3.6]) {
      const x = src.x + dx * k * src.scale;
      const z = src.z + dz * k * src.scale;
      this.particles.emit('leaves', x, src.y + 0.6, z, 7, undefined, leaves, 0.7);
      this.particles.emit('dust', x, src.y + 0.2, z, 3, undefined, undefined, 0.5);
    }
    this.hooks.onTreeLanded?.(f.node, src.x + dx * 2.5, src.z + dz * 2.5);
  }

  private addStump(node: GatherNode): void {
    if (this.stumpIndex.has(node.id)) return;
    const i = this.stumps.count++;
    this.stumpIndex.set(node.id, i);
    const t = node.source as TreeInstance;
    const r = TRUNK_RADIUS[t.species] * t.scale * 1.08;
    qa.setFromAxisAngle(up, t.rotY);
    m.compose(vp.set(t.x, t.y - 0.02, t.z), qa, vs.set(r, Math.min(t.scale, 1.2), r));
    this.stumps.setMatrixAt(i, m);
    this.stumps.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------ instances

  /** Writes a matrix for every instance that draws `node`. */
  private setNodeMatrix(node: GatherNode, matrix: Matrix4): void {
    let refs: readonly InstanceRef[];
    if (node.kind === 'berryBush') refs = this.ref(this.berries, this.berryIndex.get(node.id));
    else if (node.kind === 'branch') refs = this.ref(this.branches, this.branchIndex.get(node.id));
    else refs = this.vegetation.refsOf(node.source);
    for (const r of refs) {
      r.mesh.setMatrixAt(r.index, matrix);
      r.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private ref(mesh: InstancedMesh, index: number | undefined): InstanceRef[] {
    return index === undefined ? [] : [{ mesh, index }];
  }

  dispose(): void {
    for (const f of this.fallers) f.mesh.dispose();
    for (const g of this.geometries) g.dispose();
    (this.ring.material as Material).dispose();
    this.stumps.dispose();
    this.berries.dispose();
    this.branches.dispose();
  }
}

/** Rocks get visibly smaller as they are mined. */
const rockVisualScale = (hp: number, maxHp: number): number => 0.55 + 0.45 * (hp / maxHp);

/**
 * Instance matrix: the scatter transform, scaled by `scaleMul`, raised by `lift`, and tilted by
 * `angle` about a horizontal world `tiltAxis` through the base (null = no tilt).
 */
function compose(
  inst: Instance,
  scaleMul: number,
  lift: number,
  tiltAxis: Vector3 | null,
  angle: number,
): Matrix4 {
  qa.setFromAxisAngle(up, inst.rotY);
  if (tiltAxis && angle !== 0) {
    qb.setFromAxisAngle(tiltAxis.normalize(), angle);
    qa.premultiply(qb);
  }
  return m.compose(vp.set(inst.x, inst.y + lift, inst.z), qa, vs.setScalar(inst.scale * scaleMul));
}
