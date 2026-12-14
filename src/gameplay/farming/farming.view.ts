import {
  type BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
import { clamp } from '../../core/math';
import { CROP_IDS, CROP_STAGES } from '../../data/crops';
import type { CropId } from '../../data/items';
import type { WorldMaterials } from '../../render/materials';
import type { FarmState } from './farming.state';
import { cropStage, isMoist } from './farming.system';
import { cropGeometry, soilGeometry } from './farming.models';
import { type Farmland, tileCenter } from './farmland';

/**
 * Draws the farm: tilled plots (darker when watered) and crops at their growth stage, one
 * InstancedMesh per crop and stage (only non-empty ones are drawn), plus the square marker on
 * the plot the action button would work. Plants pop when planted, grow a stage or are picked.
 */

const DRY = new Color(1, 1, 1);
const WET = new Color(0.58, 0.55, 0.58);
const m = new Matrix4();
const q = new Quaternion();
const up = new Vector3(0, 1, 0);
const pos = new Vector3();
const scl = new Vector3();
const col = new Color();

const easeOutBack = (t: number): number => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);

export class FarmingView {
  readonly group = new Group();
  private readonly soil: InstancedMesh;
  private readonly crops = new Map<string, InstancedMesh>();
  private readonly marker: Mesh;
  private readonly geometries: BufferGeometry[] = [];
  /** Tile → seconds since it popped (plant/grow/harvest). */
  private readonly pops = new Map<number, number>();
  private readonly heights = new Map<number, number>();
  private dirty = true;
  private refresh = 0;
  private time = 0;

  constructor(
    private readonly land: Farmland,
    materials: WorldMaterials,
    private readonly groundHeight: (x: number, z: number) => number,
  ) {
    this.group.name = 'farm';
    const n = Math.max(land.usable.size, 1);
    this.soil = new InstancedMesh(this.keep(soilGeometry()), materials.flat, n);
    this.soil.receiveShadow = true;
    this.soil.instanceMatrix.setUsage(DynamicDrawUsage);
    this.soil.setColorAt(0, DRY);
    this.soil.frustumCulled = false;
    this.soil.name = 'farm-soil';
    this.group.add(this.soil);
    for (const crop of CROP_IDS) {
      for (let s = 0; s < CROP_STAGES; s++) {
        const mesh = new InstancedMesh(this.keep(cropGeometry(crop, s)), materials.crop, n);
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        mesh.castShadow = s >= 2;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false; // the whole field is one small area; culling per mesh isn't worth it
        mesh.count = 0;
        mesh.visible = false;
        mesh.name = `crop-${crop}-${s}`;
        this.crops.set(`${crop}:${s}`, mesh);
        this.group.add(mesh);
      }
    }
    this.marker = new Mesh(
      this.keep(new RingGeometry(0.6, 0.7, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2)),
      new MeshBasicMaterial({
        color: 0xfff1d0,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    this.marker.visible = false;
    this.marker.renderOrder = 2;
    this.group.add(this.marker);
  }

  private keep<G extends BufferGeometry>(g: G): G {
    this.geometries.push(g);
    return g;
  }

  private heightOf(tile: number): number {
    let h = this.heights.get(tile);
    if (h === undefined) {
      const c = tileCenter(this.land, tile);
      h = this.groundHeight(c.x, c.z);
      this.heights.set(tile, h);
    }
    return h;
  }

  /** Something changed on these plots: redraw and give them a little pop. */
  pop(tiles: readonly number[]): void {
    for (const t of tiles) this.pops.set(t, 0);
    this.dirty = true;
  }

  markDirty(): void {
    this.dirty = true;
  }

  /** Square marker on the targeted plot; colour shows whether the action can happen. */
  highlight(tile: number | null, ok: boolean): void {
    this.marker.visible = tile !== null;
    if (tile === null) return;
    const c = tileCenter(this.land, tile);
    this.marker.position.set(c.x, this.heightOf(tile) + 0.1, c.z);
    this.marker.scale.setScalar(1 + Math.sin(this.time * 5) * 0.03);
    (this.marker.material as MeshBasicMaterial).color.set(ok ? 0xfff1d0 : 0xff9a8a);
  }

  update(dt: number, state: FarmState, now: number): void {
    this.time += dt;
    for (const [t, age] of this.pops) {
      if (age > 0.5) this.pops.delete(t);
      else this.pops.set(t, age + dt);
    }
    this.refresh += dt;
    // Redraw on change, while popping, and once a second (soil drying out).
    if (!this.dirty && this.pops.size === 0 && this.refresh < 1) return;
    this.refresh = 0;
    this.dirty = false;
    this.rebuild(state, now);
  }

  private rebuild(state: FarmState, now: number): void {
    const counts = new Map<InstancedMesh, number>();
    let soil = 0;
    for (const [tile, plot] of state.plots) {
      const c = tileCenter(this.land, tile);
      const y = this.heightOf(tile);
      const pop = this.pops.get(tile);
      // Soil darkens when watered and dries back over its last minute of moisture.
      const wet = isMoist(plot, now) ? clamp((plot.moistUntil - now) / 60, 0, 1) : 0;
      m.compose(pos.set(c.x, y + 0.02, c.z), q.identity(), scl.set(1, 1, 1));
      this.soil.setMatrixAt(soil, m);
      this.soil.setColorAt(soil, col.copy(DRY).lerp(WET, wet));
      soil++;

      if (!plot.crop) continue;
      const stage = cropStage(plot.crop);
      const mesh = this.crops.get(`${plot.crop.id}:${stage}`)!;
      const i = counts.get(mesh) ?? 0;
      counts.set(mesh, i + 1);
      const k = pop === undefined ? 1 : 0.4 + 0.6 * easeOutBack(clamp(pop / 0.45, 0, 1));
      const jitter = ((tile * 2654435761) >>> 0) / 4294967296;
      q.setFromAxisAngle(up, jitter * Math.PI * 2);
      const s = (0.92 + jitter * 0.16) * k;
      m.compose(pos.set(c.x, y + 0.06, c.z), q, scl.set(s, s, s));
      mesh.setMatrixAt(i, m);
    }
    this.soil.count = soil;
    this.soil.instanceMatrix.needsUpdate = true;
    if (this.soil.instanceColor) this.soil.instanceColor.needsUpdate = true;
    for (const mesh of this.crops.values()) {
      const n = counts.get(mesh) ?? 0;
      mesh.count = n;
      mesh.visible = n > 0;
      if (n > 0) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** World position of a plot's plant top (for particles and labels). */
  plantTop(tile: number, crop: CropId | null): Vector3 {
    const c = tileCenter(this.land, tile);
    const h = crop === 'corn' ? 1.2 : crop === 'pumpkin' ? 0.45 : 0.3;
    return new Vector3(c.x, this.heightOf(tile) + h, c.z);
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    (this.marker.material as MeshBasicMaterial).dispose();
    this.soil.dispose();
    for (const mesh of this.crops.values()) mesh.dispose();
  }
}
