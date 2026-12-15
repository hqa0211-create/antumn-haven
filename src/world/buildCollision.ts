import { CollisionWorld } from './collision';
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
  MAX_WALK_HEIGHT,
  PASTURE,
  RAIN_BARREL,
  RIVER_FISHING_SPOTS,
  SCARECROW,
  SIGNPOST,
  VILLAGE_HOUSES,
  WELL,
} from './layout/valley';
import { rockRadius, treeRadius, type ValleyScatter } from './scatter';
import type { Heightfield } from './terrain/heightfield';

/** Builds the collision world for the valley from the layout and the vegetation scatter. */
export function buildCollision(hf: Heightfield, scatter: ValleyScatter): CollisionWorld {
  const world = new CollisionWorld(hf);

  // Trees and rocks are tagged with their scatter instance so gathering can remove them.
  for (const t of scatter.trees) {
    if (t.y > MAX_WALK_HEIGHT + 1) continue;
    world.addCircle(t.x, t.z, treeRadius(t), t);
  }
  for (const r of scatter.rocks) world.addCircle(r.x, r.z, rockRadius(r), r);
  for (const s of scatter.standingStones) world.addCircle(s.x, s.z, 0.45 * s.scale);

  // Buildings.
  world.addBox(
    COTTAGE.x,
    COTTAGE.z,
    COTTAGE.width / 2 + 0.25,
    COTTAGE.depth / 2 + 0.25,
    COTTAGE.rotY,
  );
  for (const px of [-2.6, 2.6])
    world.addCircle(COTTAGE.x + px, COTTAGE.z + COTTAGE.depth / 2 + 1.9, 0.18);
  for (const h of VILLAGE_HOUSES)
    world.addBox(h.x, h.z, h.width / 2 + 0.2, h.depth / 2 + 0.2, h.rotY);
  world.addCircle(WELL.x, WELL.z, 1.15);

  // Farm fence (gap on the west side for the gate).
  const hw = FARM.width / 2;
  const hd = FARM.depth / 2;
  const t = 0.12;
  world.addBox(FARM.x, FARM.z - hd, hw, t, 0);
  world.addBox(FARM.x, FARM.z + hd, hw, t, 0);
  world.addBox(FARM.x + hw, FARM.z, t, hd, 0);
  const westX = FARM.x - hw;
  const gateTop = FARM_GATE.z - FARM_GATE.width / 2;
  const gateBottom = FARM_GATE.z + FARM_GATE.width / 2;
  const topLen = gateTop - (FARM.z - hd);
  const bottomLen = FARM.z + hd - gateBottom;
  world.addBox(westX, FARM.z - hd + topLen / 2, t, topLen / 2, 0);
  world.addBox(westX, gateBottom + bottomLen / 2, t, bottomLen / 2, 0);

  // Pasture fence (gap on the west side, facing the farm).
  {
    const p = PASTURE;
    const cx = (p.x0 + p.x1) / 2;
    const hx = (p.x1 - p.x0) / 2;
    world.addBox(cx, p.z0, hx, t, 0);
    world.addBox(cx, p.z1, hx, t, 0);
    world.addBox(p.x1, (p.z0 + p.z1) / 2, t, (p.z1 - p.z0) / 2, 0);
    const g0 = p.gateZ - p.gateWidth / 2;
    const g1 = p.gateZ + p.gateWidth / 2;
    world.addBox(p.x0, (p.z0 + g0) / 2, t, (g0 - p.z0) / 2, 0);
    world.addBox(p.x0, (g1 + p.z1) / 2, t, (p.z1 - g1) / 2, 0);
  }

  // The market stall (counter, posts and back shelf).
  world.addBox(MARKET.x, MARKET.z, 1.75, 1.35, MARKET.rotY);

  // Small props.
  for (const l of LANTERNS) world.addCircle(l.x, l.z, 0.22);
  world.addCircle(SIGNPOST.x, SIGNPOST.z, 0.22);
  world.addCircle(SCARECROW.x, SCARECROW.z, 0.3);
  world.addCircle(RAIN_BARREL.x, RAIN_BARREL.z, 0.5);
  // Fishing-spot sign posts (the post sits at local (-0.95, -0.7) of the landing).
  for (const s of RIVER_FISHING_SPOTS) {
    const c = Math.cos(s.facing);
    const n = Math.sin(s.facing);
    world.addCircle(s.bankX - 0.95 * c - 0.7 * n, s.bankZ + 0.95 * n - 0.7 * c, 0.15);
  }
  for (const zone of BUILD_ZONES) {
    const sign = plotSign(zone);
    world.addBox(sign.x, sign.z, 0.48, 0.1, sign.rotY);
  }
  for (const b of HAY_BALES) world.addCircle(b.x, b.z, 0.75);

  world.addWalkSurface(BRIDGE);
  world.addWalkSurface(DOCK);
  return world;
}
