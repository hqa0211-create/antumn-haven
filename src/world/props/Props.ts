import { type BufferGeometry, Group, Mesh } from 'three';
import type { WorldMaterials } from '../../render/materials';
import {
  BUILD_ZONES,
  BRIDGE,
  plotSign,
  COTTAGE,
  DOCK,
  FARM,
  FARM_GATE,
  HAY_BALES,
  LANTERNS,
  MARKET,
  PASTURE,
  RAIN_BARREL,
  RIVER_FISHING_SPOTS,
  ROWBOAT,
  SCARECROW,
  SIGNPOST,
  VILLAGE_HOUSES,
  WELL,
} from '../layout/valley';
import type { LightSource } from '../effects/LanternLights';
import type { Heightfield } from '../terrain/heightfield';
import { buildHouse } from './house';
import { buildMarketStall, buildMerchant, MARKET_LANTERN_LOCAL } from './market';
import {
  buildDeck,
  buildFence,
  buildFishingLanding,
  buildHayBale,
  buildLantern,
  buildPlotSign,
  buildPlotStake,
  buildRainBarrel,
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
  /** The market's merchant (animated by the game: a gentle idle sway). */
  readonly merchant: Mesh;
  /** Where lanterns and lit windows cast light at night. */
  readonly lights: LightSource[];
  dispose(): void;
}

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
  const lights: LightSource[] = [];
  // In front of a house's door, a little above head height.
  const doorLight = (h: typeof COTTAGE, strength: number) => {
    const d = h.depth / 2 + 0.9;
    const x = h.x + Math.sin(h.rotY) * d;
    const z = h.z + Math.cos(h.rotY) * d;
    lights.push({ x, y: ground(x, z) + 2.3, z, strength, range: 10 });
  };
  doorLight(COTTAGE, 1.3);
  for (const h of VILLAGE_HOUSES) doorLight(h, 0.9);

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
    lights.push({ x: l.x + 0.38, y: ground(l.x, l.z) + 1.55, z: l.z, strength: 1, range: 9 });
    solid.push(g.solid);
    glow.push(g.glow);
  }
  solid.push(buildSignpost(SIGNPOST.x, ground(SIGNPOST.x, SIGNPOST.z), SIGNPOST.z));
  for (const b of HAY_BALES) solid.push(buildHayBale(b.x, ground(b.x, b.z), b.z, b.rot));
  solid.push(buildRainBarrel(RAIN_BARREL.x, ground(RAIN_BARREL.x, RAIN_BARREL.z), RAIN_BARREL.z));
  for (const s of RIVER_FISHING_SPOTS)
    solid.push(buildFishingLanding(s.bankX, ground(s.bankX, s.bankZ), s.bankZ, s.facing));
  // Building plots: a stake at each corner and a sign by the corner nearest the cottage.
  for (const zone of BUILD_ZONES) {
    const corners = [
      { x: zone.x0 - 0.25, z: zone.z0 - 0.25 },
      { x: zone.x1 + 0.25, z: zone.z0 - 0.25 },
      { x: zone.x1 + 0.25, z: zone.z1 + 0.25 },
      { x: zone.x0 - 0.25, z: zone.z1 + 0.25 },
    ];
    corners.forEach((c, i) =>
      solid.push(buildPlotStake(c.x, ground(c.x, c.z), c.z, (i * Math.PI) / 2 + 0.6)),
    );
    const sign = plotSign(zone);
    solid.push(buildPlotSign(sign.x, ground(sign.x, sign.z), sign.z, sign.rotY));
  }
  // The village market stall.
  {
    const my = ground(MARKET.x, MARKET.z);
    const stall = buildMarketStall(MARKET.x, my, MARKET.z, MARKET.rotY);
    solid.push(stall.solid);
    glow.push(stall.glow);
    const [lx, ly, lz] = MARKET_LANTERN_LOCAL;
    const c = Math.cos(MARKET.rotY);
    const sn = Math.sin(MARKET.rotY);
    lights.push({
      x: MARKET.x + c * lx + sn * lz,
      y: my + ly,
      z: MARKET.z - sn * lx + c * lz,
      strength: 1,
      range: 9,
    });
  }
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
  // Pasture: a fence round the animals' field, with a gap facing the farm.
  {
    const p = PASTURE;
    const g0 = p.gateZ - p.gateWidth / 2;
    const g1 = p.gateZ + p.gateWidth / 2;
    solid.push(
      buildFence([
        fp(p.x0, g0),
        fp(p.x0, p.z0),
        fp(p.x1, p.z0),
        fp(p.x1, p.z1),
        fp(p.x0, p.z1),
        fp(p.x0, g1),
      ]),
    );
  }
  // The field inside the fence is farmland: plots, soil and crops are drawn by the farming
  // view (gameplay/farming), not here.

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

  // The merchant stands behind the counter.
  const merchantGeo = buildMerchant();
  const merchant = new Mesh(merchantGeo, materials.flat);
  merchant.name = 'merchant';
  const mz = -0.35;
  merchant.position.set(
    MARKET.x + Math.sin(MARKET.rotY) * mz,
    ground(MARKET.x, MARKET.z),
    MARKET.z + Math.cos(MARKET.rotY) * mz,
  );
  merchant.rotation.y = MARKET.rotY;
  merchant.castShadow = true;
  group.add(merchant);

  return {
    group,
    chimney: cottage.chimney ?? [COTTAGE.x, 6, COTTAGE.z],
    rowboat,
    merchant,
    lights,
    dispose() {
      solidGeo.dispose();
      glowGeo.dispose();
      boatGeo.dispose();
      merchantGeo.dispose();
    },
  };
}
