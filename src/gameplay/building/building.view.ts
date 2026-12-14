import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  type Raycaster,
  Vector3,
} from 'three';
import { type BuildableId, BUILDABLE_IDS, BUILDABLES } from '../../data/buildings';
import type { WorldMaterials } from '../../render/materials';
import { BUILD_ZONES, buildZoneAt } from '../../world/layout/valley';
import type { PlacedStructure } from './building.state';
import { footprintOf, groundRange } from './building.system';
import { type BuildableModel, buildableModel, previewGeometry } from './building.models';

/**
 * Everything you see of building: the structures themselves (one instanced mesh per type and
 * material, so a farm full of fences still costs a few draw calls), the see-through placement
 * preview with its footprint frame, a placement grid draped over the ground around the cursor,
 * the outlines of the building plots, and the little animations: structures rising into place,
 * shrinking away when removed, gates swinging open as the player walks through, chest lids.
 */

type Height = (x: number, z: number) => number;

const up = new Vector3(0, 1, 0);
const m = new Matrix4();
const m2 = new Matrix4();
const q = new Quaternion();
const vp = new Vector3();
const vs = new Vector3();

const GROW = 16;

interface Slot {
  readonly s: PlacedStructure;
  y: number;
  /** 0 → 1 while rising into place (1 = done). */
  build: number;
  /** 1 → 0 while being removed (null = not leaving). */
  leave: number | null;
  /** Moving part angle (gate door / chest lid). */
  angle: number;
  angleTarget: number;
}

class TypeMeshes {
  solid: InstancedMesh;
  glow: InstancedMesh | null;
  moving: InstancedMesh | null;
  readonly slots: Slot[] = [];

  constructor(
    readonly type: BuildableId,
    readonly model: BuildableModel,
    materials: WorldMaterials,
    private readonly group: Group,
  ) {
    this.solid = this.make(model.solid, materials.flat, GROW, true);
    this.glow = model.glow ? this.make(model.glow, materials.glow, GROW, false) : null;
    this.moving = model.moving
      ? this.make(model.moving.geometry, materials.flat, GROW, true)
      : null;
  }

  private make(geo: BufferGeometry, mat: Material, cap: number, shadow: boolean): InstancedMesh {
    const mesh = new InstancedMesh(geo, mat, cap);
    mesh.count = 0;
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.name = `built-${this.type}`;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.group.add(mesh);
    return mesh;
  }

  ensureCapacity(n: number): void {
    const cap = this.solid.instanceMatrix.count;
    if (n <= cap) return;
    const next = Math.max(n, cap * 2);
    const grow = (old: InstancedMesh | null, shadow: boolean): InstancedMesh | null => {
      if (!old) return null;
      const mesh = this.make(old.geometry, old.material as Material, next, shadow);
      for (let i = 0; i < old.count; i++) {
        old.getMatrixAt(i, m);
        mesh.setMatrixAt(i, m);
      }
      mesh.count = old.count;
      mesh.visible = old.visible;
      this.group.remove(old);
      old.dispose();
      return mesh;
    };
    this.solid = grow(this.solid, true)!;
    this.glow = grow(this.glow, false);
    this.moving = grow(this.moving, true);
  }

  setCount(n: number): void {
    for (const mesh of [this.solid, this.glow, this.moving]) {
      if (!mesh) continue;
      mesh.count = n;
      mesh.visible = n > 0;
    }
  }

  /** Writes instance `i`'s matrices from its slot. */
  write(i: number): void {
    const slot = this.slots[i]!;
    const { s } = slot;
    let sy = 1;
    let sxz = 1;
    if (slot.leave !== null) {
      const k = slot.leave;
      sy = sxz = Math.max(0.001, k * k);
    } else if (slot.build < 1) {
      const t = slot.build;
      // Rise with a little overshoot, settling at full size.
      sy = Math.max(0.001, 1 - Math.pow(1 - t, 3) + Math.sin(t * Math.PI) * 0.12);
      sxz = 0.85 + 0.15 * Math.min(1, t * 1.4);
    }
    q.setFromAxisAngle(up, s.rot);
    m.compose(vp.set(s.x, slot.y, s.z), q, vs.set(sxz, sy, sxz));
    this.solid.setMatrixAt(i, m);
    this.glow?.setMatrixAt(i, m);
    if (this.moving && this.model.moving) {
      const [px, py, pz] = this.model.moving.pivot;
      const axis = this.type === 'fenceGate' ? 'y' : 'x';
      m2.makeRotationAxis(axis === 'y' ? up : vs.set(1, 0, 0), slot.angle).setPosition(px, py, pz);
      this.moving.setMatrixAt(i, m2.premultiply(m));
    }
  }

  flush(): void {
    this.solid.instanceMatrix.needsUpdate = true;
    if (this.glow) this.glow.instanceMatrix.needsUpdate = true;
    if (this.moving) this.moving.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [this.solid, this.glow, this.moving]) mesh?.dispose();
    this.model.solid.dispose();
    this.model.glow?.dispose();
    this.model.moving?.geometry.dispose();
  }
}

// ------------------------------------------------------------------ ground-hugging overlays

/** A frame (rectangle outline) plus a little arrow on the front edge, in unit-free local space. */
function frameGeometry(hw: number, hd: number, width: number): BufferGeometry {
  const pos: number[] = [];
  const quad = (x0: number, z0: number, x1: number, z1: number) => {
    pos.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0);
  };
  const ow = hw + width / 2;
  const od = hd + width / 2;
  quad(-ow, -od, ow, -od + width);
  quad(-ow, od - width, ow, od);
  quad(-ow, -od + width, -ow + width, od - width);
  quad(ow - width, -od + width, ow, od - width);
  // Front arrow (points toward +z, outside the frame).
  const a = Math.min(0.35, hw * 0.6);
  pos.push(-a, 0, od + 0.08, 0, 0, od + 0.08 + a * 0.9, a, 0, od + 0.08);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  return g;
}

const GRID_RADIUS = 6;
const GRID_SEG = 0.5;
const GRID_WIDTH = 0.035;
/** Enough quads for 0.5 m lines across the grid's diameter in both directions. */
const GRID_MAX_QUADS =
  2 * (Math.ceil((GRID_RADIUS * 2) / 0.5) + 2) * Math.ceil((GRID_RADIUS * 2) / GRID_SEG);

export class BuildingView {
  readonly group = new Group();
  private readonly types = new Map<BuildableId, TypeMeshes>();
  private readonly where = new Map<number, { type: BuildableId; index: number }>();
  private readonly leaving: Slot[] = [];

  private readonly ghostMaterial = new MeshLambertMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.62,
    depthWrite: true,
  });
  private readonly ghosts = new Map<BuildableId, Mesh>();
  private ghost: Mesh | null = null;
  private readonly frames = new Map<BuildableId, BufferGeometry>();
  private readonly frameMaterial = new MeshBasicMaterial({
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  private readonly frame: Mesh;
  private readonly selectMaterial = new MeshBasicMaterial({
    color: 0xffd56a,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  private readonly selectFrame: Mesh;

  private readonly grid: Mesh;
  private readonly gridGeo = new BufferGeometry();
  private gridKey = '';
  private readonly zones: Mesh;
  private time = 0;

  constructor(
    materials: WorldMaterials,
    private readonly height: Height,
  ) {
    this.group.name = 'buildings';
    for (const id of BUILDABLE_IDS)
      this.types.set(id, new TypeMeshes(id, buildableModel(id), materials, this.group));

    this.frame = new Mesh(new BufferGeometry(), this.frameMaterial);
    this.frame.visible = false;
    this.frame.renderOrder = 2;
    this.selectFrame = new Mesh(new BufferGeometry(), this.selectMaterial);
    this.selectFrame.visible = false;
    this.selectFrame.renderOrder = 2;

    // Grid: preallocated, rebuilt around the cursor when it moves to another cell.
    const vcount = GRID_MAX_QUADS * 6;
    this.gridGeo.setAttribute('position', new BufferAttribute(new Float32Array(vcount * 3), 3));
    this.gridGeo.setAttribute('color', new BufferAttribute(new Float32Array(vcount * 4), 4));
    this.gridGeo.setDrawRange(0, 0);
    this.grid = new Mesh(
      this.gridGeo,
      new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
    );
    this.grid.frustumCulled = false;
    this.grid.visible = false;
    this.grid.renderOrder = 1;

    this.zones = new Mesh(
      this.zoneGeometry(),
      new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
    );
    this.zones.visible = false;
    this.zones.renderOrder = 1;
    this.group.add(this.frame, this.selectFrame, this.grid, this.zones);
  }

  // ---------------------------------------------------------------- structures

  /** Adds a structure (animated = rises into place). */
  add(s: PlacedStructure, animated: boolean): void {
    const t = this.types.get(s.type)!;
    t.ensureCapacity(t.slots.length + 1);
    const slot: Slot = {
      s,
      y: this.baseY(s),
      build: animated ? 0 : 1,
      leave: null,
      angle: 0,
      angleTarget: 0,
    };
    t.slots.push(slot);
    this.where.set(s.id, { type: s.type, index: t.slots.length - 1 });
    t.setCount(t.slots.length);
    t.write(t.slots.length - 1);
    t.flush();
  }

  /** Re-reads a structure's position (after a move or a turn). */
  refresh(s: PlacedStructure, animated: boolean): void {
    const w = this.where.get(s.id);
    if (!w) return;
    const t = this.types.get(w.type)!;
    const slot = t.slots[w.index]!;
    slot.y = this.baseY(s);
    if (animated) slot.build = 0.55;
    t.write(w.index);
    t.flush();
  }

  /** Removes a structure (animated = shrinks away first). */
  remove(s: PlacedStructure, animated: boolean): void {
    const w = this.where.get(s.id);
    if (!w) return;
    const t = this.types.get(w.type)!;
    const slot = t.slots[w.index]!;
    if (animated) {
      // A stand-in keeps shrinking in a spare instance slot until it's gone.
      this.leaving.push({ ...slot, leave: 1 });
    }
    // Swap-remove.
    const last = t.slots.length - 1;
    if (w.index !== last) {
      const moved = t.slots[last]!;
      t.slots[w.index] = moved;
      this.where.set(moved.s.id, { type: w.type, index: w.index });
    }
    t.slots.pop();
    this.where.delete(s.id);
    for (let i = 0; i < t.slots.length; i++) t.write(i);
    t.setCount(t.slots.length);
    t.flush();
  }

  private baseY(s: PlacedStructure): number {
    return groundRange(footprintOf(s.type, s.x, s.z, s.rot), this.height).min - 0.02;
  }

  /** Opens (or closes) a chest's lid. */
  setChestOpen(id: number | null): void {
    const t = this.types.get('storageChest')!;
    for (const slot of t.slots) slot.angleTarget = slot.s.id === id ? -1.25 : 0;
  }

  /** The structure a ray hits (its solid shape), if any. */
  pick(raycaster: Raycaster): { id: number; distance: number } | null {
    let best: { id: number; distance: number } | null = null;
    for (const t of this.types.values()) {
      if (t.slots.length === 0) continue;
      t.solid.computeBoundingSphere();
      for (const hit of raycaster.intersectObject(t.solid, false)) {
        if (hit.instanceId === undefined) continue;
        const slot = t.slots[hit.instanceId];
        if (slot && (!best || hit.distance < best.distance))
          best = { id: slot.s.id, distance: hit.distance };
        break;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- preview

  /**
   * Shows the placement preview of `type` at (x, y, z, rot), tinted by `valid`, with the grid
   * around (gx, gz) at `step` metres (0 = free placement: a faint 1 m guide).
   */
  showPreview(
    type: BuildableId,
    x: number,
    y: number,
    z: number,
    rot: number,
    valid: boolean,
    step: number,
  ): void {
    let ghost = this.ghosts.get(type);
    if (!ghost) {
      ghost = new Mesh(previewGeometry(this.types.get(type)!.model), this.ghostMaterial);
      ghost.renderOrder = 3;
      ghost.name = `ghost-${type}`;
      this.ghosts.set(type, ghost);
      this.group.add(ghost);
    }
    if (this.ghost !== ghost) {
      if (this.ghost) this.ghost.visible = false;
      this.ghost = ghost;
    }
    ghost.visible = true;
    ghost.position.set(x, y + 0.02, z);
    ghost.rotation.y = rot;
    this.ghostMaterial.color.set(valid ? 0xb8ffb0 : 0xff9a8a);
    this.ghostMaterial.emissive.set(valid ? 0x1d4a18 : 0x5a1410);

    this.frame.geometry = this.frameFor(type);
    this.frame.visible = true;
    this.frame.position.set(x, y + 0.06, z);
    this.frame.rotation.y = rot;
    this.frameMaterial.color.set(valid ? 0x8dff7a : 0xff6a55);

    this.updateGrid(x, z, step);
    this.grid.visible = true;
  }

  hidePreview(): void {
    if (this.ghost) this.ghost.visible = false;
    this.frame.visible = false;
    this.grid.visible = false;
  }

  /** Gold frame around the selected structure (null hides it). */
  showSelection(s: PlacedStructure | null): void {
    this.selectFrame.visible = s !== null;
    if (!s) return;
    this.selectFrame.geometry = this.frameFor(s.type);
    this.selectFrame.position.set(s.x, this.baseY(s) + 0.07, s.z);
    this.selectFrame.rotation.y = s.rot;
  }

  /** Building plot outlines (shown in build mode). */
  showZones(on: boolean): void {
    this.zones.visible = on;
  }

  private frameFor(type: BuildableId): BufferGeometry {
    let g = this.frames.get(type);
    if (!g) {
      const def = BUILDABLES[type];
      g = frameGeometry(def.w / 2, def.d / 2, 0.09);
      this.frames.set(type, g);
    }
    return g;
  }

  /** Grid lines draped on the ground around (cx, cz), fading out toward the edge. */
  private updateGrid(cx: number, cz: number, step: number): void {
    const s = step || 1;
    const gx = Math.round(cx / s) * s;
    const gz = Math.round(cz / s) * s;
    const key = `${gx}|${gz}|${step}`;
    if (key === this.gridKey) return;
    this.gridKey = key;
    const pos = this.gridGeo.getAttribute('position') as BufferAttribute;
    const col = this.gridGeo.getAttribute('color') as BufferAttribute;
    const P = pos.array as Float32Array;
    const C = col.array as Float32Array;
    let v = 0;
    const R = GRID_RADIUS;
    const hw = GRID_WIDTH / 2;
    const free = step === 0;
    const vertex = (x: number, z: number, alpha: number, inZone: boolean) => {
      P[v * 3] = x;
      P[v * 3 + 1] = this.height(x, z) + 0.035;
      P[v * 3 + 2] = z;
      C[v * 4] = 1;
      C[v * 4 + 1] = inZone ? 0.96 : 0.55;
      C[v * 4 + 2] = inZone ? 0.82 : 0.45;
      C[v * 4 + 3] = alpha;
      v++;
    };
    const fade = (x: number, z: number, major: boolean): number => {
      const d = Math.hypot(x - cx, z - cz) / R;
      const k = Math.max(0, 1 - d);
      return k * k * (major ? 0.6 : 0.32) * (free ? 0.55 : 1);
    };
    const lines = Math.ceil((R * 2) / s);
    for (const vertical of [true, false]) {
      for (let i = -lines / 2; i <= lines / 2; i++) {
        const c = (vertical ? gx : gz) + i * s;
        const major = Math.abs(c - Math.round(c)) < 1e-3;
        for (let t = -R; t < R - 1e-6; t += GRID_SEG) {
          if (v + 6 > GRID_MAX_QUADS * 6) break;
          const a0 = (vertical ? gz : gx) + t;
          const a1 = a0 + GRID_SEG;
          const [x0, z0, x1, z1] = vertical ? [c, a0, c, a1] : [a0, c, a1, c];
          const al0 = fade(x0, z0, major);
          const al1 = fade(x1, z1, major);
          if (al0 <= 0.003 && al1 <= 0.003) continue;
          const z0in = buildZoneAt(x0, z0) !== null;
          const z1in = buildZoneAt(x1, z1) !== null;
          const ox = vertical ? hw : 0;
          const oz = vertical ? 0 : hw;
          vertex(x0 - ox, z0 - oz, al0, z0in);
          vertex(x1 - ox, z1 - oz, al1, z1in);
          vertex(x1 + ox, z1 + oz, al1, z1in);
          vertex(x0 - ox, z0 - oz, al0, z0in);
          vertex(x1 + ox, z1 + oz, al1, z1in);
          vertex(x0 + ox, z0 + oz, al0, z0in);
        }
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.gridGeo.setDrawRange(0, v);
  }

  /** Draped outline ribbons + a faint wash over every building plot. */
  private zoneGeometry(): BufferGeometry {
    const pos: number[] = [];
    const col: number[] = [];
    const edge = new Color(0xffe2a8);
    const wash = new Color(0xfff2c8);
    const vert = (x: number, z: number, c: Color, a: number, lift: number) => {
      pos.push(x, this.height(x, z) + lift, z);
      col.push(c.r, c.g, c.b, a);
    };
    for (const zone of BUILD_ZONES) {
      // Wash: 1 m quads.
      for (let x = zone.x0; x < zone.x1 - 1e-6; x += 1) {
        for (let z = zone.z0; z < zone.z1 - 1e-6; z += 1) {
          const x1 = Math.min(x + 1, zone.x1);
          const z1 = Math.min(z + 1, zone.z1);
          for (const [px, pz] of [
            [x, z],
            [x, z1],
            [x1, z1],
            [x, z],
            [x1, z1],
            [x1, z],
          ] as const)
            vert(px, pz, wash, 0.1, 0.03);
        }
      }
      // Border ribbon, 0.16 m wide, in 0.5 m pieces so it follows the ground.
      const w = 0.16;
      const sides: [number, number, number, number][] = [
        [zone.x0, zone.z0, zone.x1, zone.z0],
        [zone.x1, zone.z0, zone.x1, zone.z1],
        [zone.x1, zone.z1, zone.x0, zone.z1],
        [zone.x0, zone.z1, zone.x0, zone.z0],
      ];
      for (const [ax, az, bx, bz] of sides) {
        const len = Math.hypot(bx - ax, bz - az);
        const n = Math.ceil(len / 0.5);
        // Inward normal (the plot is to the right of each side going round).
        const nx = -(bz - az) / len;
        const nz = (bx - ax) / len;
        for (let i = 0; i < n; i++) {
          // Dashes: every other half-metre is lighter.
          const a = i % 2 ? 0.55 : 0.95;
          const t0 = i / n;
          const t1 = (i + 1) / n;
          const p0 = { x: ax + (bx - ax) * t0, z: az + (bz - az) * t0 };
          const p1 = { x: ax + (bx - ax) * t1, z: az + (bz - az) * t1 };
          vert(p0.x, p0.z, edge, a, 0.05);
          vert(p1.x, p1.z, edge, a, 0.05);
          vert(p1.x + nx * w, p1.z + nz * w, edge, a, 0.05);
          vert(p0.x, p0.z, edge, a, 0.05);
          vert(p1.x + nx * w, p1.z + nz * w, edge, a, 0.05);
          vert(p0.x + nx * w, p0.z + nz * w, edge, a, 0.05);
        }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(col), 4));
    return g;
  }

  // ---------------------------------------------------------------- per frame

  /** Animations; `player` opens gates as it walks through. */
  update(dt: number, player: { x: number; z: number }): void {
    this.time += dt;
    for (const t of this.types.values()) {
      let dirty = false;
      const def = BUILDABLES[t.type];
      for (let i = 0; i < t.slots.length; i++) {
        const slot = t.slots[i]!;
        let changed = false;
        if (slot.build < 1) {
          slot.build = Math.min(1, slot.build + dt / def.buildTime);
          changed = true;
        }
        if (t.type === 'fenceGate') {
          // Swing open (away from the player) when they come close.
          const dx = player.x - slot.s.x;
          const dz = player.z - slot.s.z;
          const near = dx * dx + dz * dz < 1.9 * 1.9;
          if (near) {
            // Which side of the gate is the player on (local z)?
            const side = dx * Math.sin(slot.s.rot) + dz * Math.cos(slot.s.rot);
            if (slot.angleTarget === 0) slot.angleTarget = side > 0 ? 1.45 : -1.45;
          } else slot.angleTarget = 0;
        }
        if (t.model.moving && Math.abs(slot.angle - slot.angleTarget) > 1e-3) {
          slot.angle += (slot.angleTarget - slot.angle) * (1 - Math.exp(-9 * dt));
          if (Math.abs(slot.angle - slot.angleTarget) < 2e-3) slot.angle = slot.angleTarget;
          changed = true;
        }
        if (changed) {
          t.write(i);
          dirty = true;
        }
      }
      if (dirty) t.flush();
    }
    this.updateLeaving(dt);
    if (this.ghost?.visible) {
      this.ghostMaterial.opacity = 0.55 + Math.sin(this.time * 5) * 0.08;
    }
    if (this.selectFrame.visible)
      this.selectMaterial.opacity = 0.7 + Math.sin(this.time * 6) * 0.25;
  }

  /** Shrinking stand-ins for removed structures, drawn in spare instance slots. */
  private updateLeaving(dt: number): void {
    if (this.leaving.length === 0) return;
    const touched = new Set<TypeMeshes>();
    for (const slot of this.leaving) slot.leave = Math.max(0, (slot.leave ?? 0) - dt * 2.6);
    for (let i = this.leaving.length - 1; i >= 0; i--)
      if (this.leaving[i]!.leave! <= 0) this.leaving.splice(i, 1);
    for (const t of this.types.values()) {
      const extra = this.leaving.filter((s) => s.s.type === t.type);
      if (extra.length === 0 && t.solid.count === t.slots.length) continue;
      t.ensureCapacity(t.slots.length + extra.length);
      const base = t.slots.length;
      extra.forEach((slot, k) => {
        t.slots.push(slot);
        t.write(base + k);
        t.slots.pop();
      });
      t.setCount(base + extra.length);
      touched.add(t);
    }
    for (const t of touched) t.flush();
  }

  dispose(): void {
    for (const t of this.types.values()) t.dispose();
    for (const g of this.ghosts.values()) g.geometry.dispose();
    for (const g of this.frames.values()) g.dispose();
    this.ghostMaterial.dispose();
    this.frameMaterial.dispose();
    this.selectMaterial.dispose();
    this.gridGeo.dispose();
    (this.grid.material as Material).dispose();
    this.zones.geometry.dispose();
    (this.zones.material as Material).dispose();
    this.frame.geometry = new BufferGeometry();
  }
}
