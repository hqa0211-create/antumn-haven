import { Color, Group, type InstancedMesh, type BufferGeometry, Vector3 } from 'three';
import type { WorldMaterials } from '../../render/materials';
import type { QualityPreset } from '../../render/quality';
import { WORLD_HALF } from '../layout/valley';
import { type Instance, TREE_SPECIES, type TreeInstance, type ValleyScatter } from '../scatter';
import { instanced, type InstanceRef } from './instancing';
import {
  bushGeometry,
  flowerGeometry,
  grassGeometry,
  mushroomGeometry,
  pumpkinGeometry,
  rockGeometry,
  standingStoneGeometry,
  TREE_TINTS,
  treeGeometry,
} from './models';

/**
 * All vegetation in the valley, drawn with GPU instancing.
 *
 * Trees are split into 25 m cells (one InstancedMesh per species per LOD per cell), grass and
 * grass into 20 m cells. Each frame, cells are switched between detailed / simplified / hidden
 * by distance, and Three.js frustum-culls each cell's mesh against the camera — so only what is
 * near and on screen is drawn.
 */

const TREE_CELL = 25;
const GRASS_CELL = 20;

interface TreeCell {
  readonly center: Vector3;
  readonly near: InstancedMesh[];
  readonly far: InstancedMesh[];
}

interface GrassCell {
  readonly center: Vector3;
  readonly grass: InstancedMesh;
  /** Grass instances sorted by rank so `count` thins them out evenly. */
  readonly grassTotal: number;
}

function bucket<T extends Instance>(items: readonly T[], cell: number): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const it of items) {
    const k = `${Math.floor((it.x + WORLD_HALF) / cell)},${Math.floor((it.z + WORLD_HALF) / cell)}`;
    let list = map.get(k);
    if (!list) map.set(k, (list = []));
    list.push(it);
  }
  return map;
}

const cellCenter = (key: string, cell: number): Vector3 => {
  const [i, j] = key.split(',').map(Number) as [number, number];
  return new Vector3(-WORLD_HALF + (i + 0.5) * cell, 1, -WORLD_HALF + (j + 0.5) * cell);
};

export class Vegetation {
  readonly group = new Group();
  private readonly treeCells: TreeCell[] = [];
  private readonly grassCells: GrassCell[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private quality: QualityPreset;
  private readonly tmp = new Vector3();
  /** Instance locations of trees, rocks and bushes (gathering moves and hides them). */
  private readonly refs = new Map<Instance, InstanceRef[]>();

  constructor(scatter: ValleyScatter, materials: WorldMaterials, quality: QualityPreset) {
    this.quality = quality;
    this.group.name = 'vegetation';
    const geo = <G extends BufferGeometry>(g: G): G => {
      this.geometries.push(g);
      return g;
    };

    // ---- Trees: per cell × species × LOD ----
    const treeGeos = new Map(
      TREE_SPECIES.map((s) => [s, [geo(treeGeometry(s, 0)), geo(treeGeometry(s, 1))] as const]),
    );
    const tint = (it: Instance): Color => TREE_TINTS[it.variant] ?? TREE_TINTS[1]!;
    for (const [key, trees] of bucket(scatter.trees, TREE_CELL)) {
      const cell: TreeCell = { center: cellCenter(key, TREE_CELL), near: [], far: [] };
      for (const species of TREE_SPECIES) {
        const list = trees.filter((t: TreeInstance) => t.species === species);
        if (!list.length) continue;
        const [g0, g1] = treeGeos.get(species)!;
        const opts = { castShadow: true, tint, name: `trees-${species}-${key}`, refs: this.refs };
        cell.near.push(instanced(g0, materials.foliage, list, opts));
        cell.far.push(instanced(g1, materials.foliage, list, opts));
      }
      for (const mesh of [...cell.near, ...cell.far]) this.group.add(mesh);
      this.treeCells.push(cell);
    }

    // ---- Grass + flowers: per cell, density-ranked ----
    const grassGeo = geo(grassGeometry());
    const flowerGeo = geo(flowerGeometry());
    const grassTint = new Color();
    const grassBuckets = bucket(
      [...scatter.grass].sort((a, b) => a.rank - b.rank),
      GRASS_CELL,
    );
    for (const [key, g] of grassBuckets) {
      const grass = instanced(grassGeo, materials.grass, g, {
        tint: (it) =>
          grassTint.setRGB(0.88 + it.rank * 0.24, 0.88 + it.rank * 0.18, 0.85 + it.rank * 0.1),
        name: `grass-${key}`,
      });
      this.group.add(grass);
      this.grassCells.push({ center: cellCenter(key, GRASS_CELL), grass, grassTotal: g.length });
    }
    // Wildflowers are sparse: one instanced mesh for the whole valley.
    this.group.add(instanced(flowerGeo, materials.grass, scatter.flowers, { name: 'flowers' }));

    // ---- Everything else: one mesh per variant, frustum-culled ----
    const byVariant = (items: readonly Instance[], variants: number) =>
      Array.from({ length: variants }, (_, v) => items.filter((it) => it.variant % variants === v));
    byVariant(scatter.rocks, 3).forEach((list, v) => {
      if (list.length)
        this.group.add(
          instanced(geo(rockGeometry(v)), materials.flat, list, {
            castShadow: true,
            name: `rocks-${v}`,
            refs: this.refs,
          }),
        );
    });
    byVariant(scatter.bushes, 3).forEach((list, v) => {
      if (list.length)
        this.group.add(
          instanced(geo(bushGeometry(v)), materials.foliage, list, {
            castShadow: true,
            name: `bushes-${v}`,
            refs: this.refs,
          }),
        );
    });
    this.group.add(
      instanced(geo(standingStoneGeometry()), materials.flat, scatter.standingStones, {
        castShadow: true,
        name: 'standing-stones',
      }),
    );
    this.group.add(
      instanced(geo(mushroomGeometry()), materials.flat, scatter.mushrooms, { name: 'mushrooms' }),
    );
    this.group.add(
      instanced(geo(mushroomGeometry(true)), materials.glow, scatter.glowMushrooms, {
        name: 'glow-mushrooms',
      }),
    );
    this.group.add(
      instanced(geo(pumpkinGeometry()), materials.flat, scatter.pumpkins, {
        castShadow: true,
        name: 'pumpkins',
      }),
    );

    this.applyQuality(quality);
  }

  applyQuality(q: QualityPreset): void {
    this.quality = q;
    for (const c of this.grassCells) c.grass.count = Math.round(c.grassTotal * q.grassDensity);
  }

  /**
   * Distance-based visibility. `camera` = camera position (for tree LOD), `focus` = the player
   * (for grass radius and draw distance).
   */
  update(camera: Vector3, focus: Vector3): void {
    const q = this.quality;
    for (const c of this.treeCells) {
      const dFocus = Math.hypot(c.center.x - focus.x, c.center.z - focus.z);
      const visible = dFocus < q.drawDistance + TREE_CELL * 0.7;
      const near =
        visible &&
        this.tmp.copy(c.center).setY(focus.y).distanceTo(camera) <
          q.treeLodDistance + TREE_CELL * 0.5;
      for (const m of c.near) m.visible = near;
      for (const m of c.far) m.visible = visible && !near;
    }
    const grassR = q.grassRadius + GRASS_CELL * 0.7;
    for (const c of this.grassCells) {
      const d = Math.hypot(c.center.x - focus.x, c.center.z - focus.z);
      c.grass.visible = d < grassR && c.grass.count > 0;
    }
  }

  /** Where a tree, rock or bush is drawn (both LODs for trees). */
  refsOf(inst: Instance): readonly InstanceRef[] {
    return this.refs.get(inst) ?? [];
  }

  get stats(): { treeCells: number; grassCells: number } {
    return { treeCells: this.treeCells.length, grassCells: this.grassCells.length };
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    this.group.traverse((o) => {
      if ((o as InstancedMesh).isInstancedMesh) (o as InstancedMesh).dispose();
    });
  }
}
