import { type BufferGeometry, Group, Mesh } from 'three';
import { createRng } from '../../core/rng';
import type { WorldMaterials } from '../../render/materials';
import {
  BRIDGE,
  COTTAGE,
  DOCK,
  FARM,
  FARM_GATE,
  HAY_BALES,
  LANTERNS,
  ROWBOAT,
  SCARECROW,
  SIGNPOST,
  VILLAGE_HOUSES,
  WELL,
} from '../layout/valley';
import type { Instance } from '../scatter';
import type { Heightfield } from '../terrain/heightfield';
import { instanced } from '../vegetation/instancing';
import { cabbageGeometry, wheatGeometry } from '../vegetation/models';
import { buildHouse } from './house';
import {
  buildDeck,
  buildFence,
  buildFurrows,
  buildHayBale,
  buildLantern,
  buildRowboat,
  buildScarecrow,
  buildSignpost,
  buildWell,
} from './structures';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface PropsHandle {
  readonly group: Group;
  /** World position of the cottage chimney top (for smoke). */
  readonly chimney: [number, number, number];
  readonly rowboat: Mesh;
  dispose(): void;
}

const FARM_ROW_STEP = 1.4;

/**
 * All handmade structures in the valley. Static solid geometry is merged into very few meshes
 * (one for buildings & structures, one for glowing windows/lanterns) to keep draw calls low.
 */
export function createProps(hf: Heightfield, materials: WorldMaterials): PropsHandle {
  const group = new Group();
  group.name = 'props';
  const solid: BufferGeometry[] = [];
  const glow: BufferGeometry[] = [];
  const ground = (x: number, z: number) => hf.sample(x, z);

  const cottage = buildHouse(COTTAGE, ground(COTTAGE.x, COTTAGE.z) - 0.05);
  solid.push(cottage.solid);
  glow.push(cottage.glow);
  for (const h of VILLAGE_HOUSES) {
    const g = buildHouse(h, ground(h.x, h.z) - 0.05);
    solid.push(g.solid);
    glow.push(g.glow);
  }

  solid.push(buildDeck(BRIDGE, 'bridge'));
  solid.push(buildDeck(DOCK, 'dock'));

  const well = buildWell(WELL.x, ground(WELL.x, WELL.z), WELL.z);
  solid.push(well.solid, well.dark);

  for (const l of LANTERNS) {
    const g = buildLantern(l.x, ground(l.x, l.z), l.z);
    solid.push(g.solid);
    glow.push(g.glow);
  }
  solid.push(buildSignpost(SIGNPOST.x, ground(SIGNPOST.x, SIGNPOST.z), SIGNPOST.z));
  for (const b of HAY_BALES) solid.push(buildHayBale(b.x, ground(b.x, b.z), b.z, b.rot));
  solid.push(buildScarecrow(SCARECROW.x, ground(SCARECROW.x, SCARECROW.z), SCARECROW.z));

  // Farm: fence (gate gap facing the cottage) + furrows.
  const hw = FARM.width / 2;
  const hd = FARM.depth / 2;
  const fp = (x: number, z: number) => ({ x, z, y: ground(x, z) });
  const gateTop = FARM_GATE.z - FARM_GATE.width / 2;
  const gateBottom = FARM_GATE.z + FARM_GATE.width / 2;
  solid.push(
    buildFence([
      fp(FARM.x - hw, gateTop),
      fp(FARM.x - hw, FARM.z - hd),
      fp(FARM.x + hw, FARM.z - hd),
      fp(FARM.x + hw, FARM.z + hd),
      fp(FARM.x - hw, FARM.z + hd),
      fp(FARM.x - hw, gateBottom),
    ]),
  );
  const farmY = ground(FARM.x, FARM.z);
  solid.push(buildFurrows(FARM.x, FARM.z, FARM.width, FARM.depth, farmY, FARM_ROW_STEP));

  const solidGeo = mergeGeometries(solid, false);
  const glowGeo = mergeGeometries(glow, false);
  for (const g of [...solid, ...glow]) g.dispose();
  if (!solidGeo || !glowGeo) throw new Error('createProps: merge failed');

  const solidMesh = new Mesh(solidGeo, materials.flat);
  solidMesh.name = 'structures';
  solidMesh.castShadow = true;
  solidMesh.receiveShadow = true;
  solidMesh.matrixAutoUpdate = false;
  const glowMesh = new Mesh(glowGeo, materials.glow);
  glowMesh.name = 'window-glow';
  glowMesh.matrixAutoUpdate = false;
  group.add(solidMesh, glowMesh);

  const boatGeo = buildRowboat(0, 0, 0);
  const rowboat = new Mesh(boatGeo, materials.flat);
  rowboat.name = 'rowboat';
  rowboat.position.set(ROWBOAT.x, -0.12, ROWBOAT.z);
  rowboat.rotation.y = ROWBOAT.rotY;
  rowboat.castShadow = true;
  group.add(rowboat);

  // Decorative crops in the first rows (real farming arrives with the farming phase).
  const rng = createRng(808);
  const wheat: Instance[] = [];
  const cabbages: Instance[] = [];
  for (let r = 0; r < 6; r++) {
    if (r === 3) continue;
    const z = FARM.z - hd + 1 + r * FARM_ROW_STEP;
    for (let x = FARM.x - hw + 1.4; x <= FARM.x + hw - 1.4; x += r < 3 ? 0.62 : 1.05) {
      const it = {
        x: x + (rng() - 0.5) * 0.1,
        z,
        y: farmY + 0.16,
        scale: 0.8 + rng() * 0.35,
        rotY: rng() * 6.28,
        variant: 0,
        rank: rng(),
      };
      (r < 3 ? wheat : cabbages).push(it);
    }
  }
  const wheatGeo = wheatGeometry();
  const cabbageGeo = cabbageGeometry();
  group.add(instanced(wheatGeo, materials.grass, wheat, { name: 'wheat' }));
  group.add(
    instanced(cabbageGeo, materials.flat, cabbages, { castShadow: true, name: 'cabbages' }),
  );

  return {
    group,
    chimney: cottage.chimney ?? [COTTAGE.x, 6, COTTAGE.z],
    rowboat,
    dispose() {
      solidGeo.dispose();
      glowGeo.dispose();
      boatGeo.dispose();
      wheatGeo.dispose();
      cabbageGeo.dispose();
    },
  };
}
