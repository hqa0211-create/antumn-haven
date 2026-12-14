import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, type Material } from 'three';
import { smoothstep } from '../../core/math';
import { fbm, valueNoise } from '../../core/noise';
import { mixColor, srgb } from '../../render/geometry';
import { GLADE_POND, HIDDEN_GLADE, VILLAGE, WORLD_HALF, WORLD_SEED } from '../layout/valley';
import { lakeEllipse, type Heightfield } from './heightfield';
import { forestDensity, inFarm, pathInfluence } from './surface';

const C = {
  meadowA: srgb(0xa3a14b),
  meadowB: srgb(0xd0aa4f),
  meadowC: srgb(0xc08a3e),
  forestA: srgb(0x9a5729),
  forestB: srgb(0xbc7436),
  forestC: srgb(0x7d4a26),
  road: srgb(0xc29462),
  roadEdge: srgb(0xa77a4c),
  trail: srgb(0x8f6640),
  soil: srgb(0x6a4128),
  soilDark: srgb(0x553321),
  sand: srgb(0xdcc590),
  wetSand: srgb(0xa8916a),
  lakeBed: srgb(0x6f6a4a),
  rock: srgb(0x8f8476),
  rockLight: srgb(0xaa9d8b),
  hill: srgb(0x8d8a45),
  glade: srgb(0x9fb257),
  plaza: srgb(0xb88f5f),
};

const out = new Color();
const tmp = new Color();

/** Stylised ground colour for a terrain face. `ny` = face normal's y (1 = flat). */
export function terrainColor(x: number, z: number, h: number, ny: number): Color {
  const n1 = valueNoise(x * 0.09, z * 0.09, WORLD_SEED + 40);
  const n2 = fbm(x * 0.035, z * 0.035, WORLD_SEED + 41, 2) * 0.5 + 0.5;

  // Meadow: olive → golden → amber patches.
  mixColor(out, C.meadowA, C.meadowB, smoothstep(0.25, 0.75, n2));
  mixColor(out, out, C.meadowC, smoothstep(0.6, 0.95, n1) * 0.5);

  // Forest floor: carpet of fallen orange leaves.
  const fd = forestDensity(x, z);
  if (fd > 0.05) {
    mixColor(tmp, C.forestA, C.forestB, n1);
    mixColor(tmp, tmp, C.forestC, smoothstep(0.55, 0.9, n2) * 0.6);
    mixColor(out, out, tmp, smoothstep(0.15, 0.7, fd));
  }

  // Lush secret glade.
  const dg = Math.hypot(x - HIDDEN_GLADE.x, z - HIDDEN_GLADE.z);
  if (dg < HIDDEN_GLADE.radius + 2) {
    mixColor(
      out,
      out,
      C.glade,
      1 - smoothstep(HIDDEN_GLADE.radius - 2, HIDDEN_GLADE.radius + 2, dg),
    );
  }

  // Village plaza.
  const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  if (dv < 8) mixColor(out, out, C.plaza, (1 - smoothstep(5, 8, dv + n1 * 1.5)) * 0.9);

  // Farm soil.
  if (inFarm(x, z, 0.4)) mixColor(out, C.soil, C.soilDark, n1 * 0.6);

  // Paths.
  const p = pathInfluence(x, z);
  if (p.road > 0) {
    mixColor(tmp, C.roadEdge, C.road, smoothstep(0.3, 0.9, p.road));
    mixColor(out, out, tmp, smoothstep(0, 0.45, p.road));
  }
  if (p.trail > 0) mixColor(out, out, C.trail, p.trail * 0.75);

  // Hills and steep slopes turn rocky.
  if (h > 4) mixColor(out, out, C.hill, smoothstep(4, 8, h) * 0.6);
  const steep = smoothstep(0.86, 0.68, ny) + smoothstep(9, 13, h);
  if (steep > 0) mixColor(out, out, n1 > 0.5 ? C.rockLight : C.rock, Math.min(steep, 1));

  // Shores and underwater.
  const nearWater =
    lakeEllipse(x, z) < 1.25 ||
    Math.hypot(x - GLADE_POND.x, z - GLADE_POND.z) < GLADE_POND.radius + 1.5;
  if (h < 0.55) {
    const sandiness = nearWater ? 1 : 0.7;
    mixColor(out, out, C.sand, smoothstep(0.55, 0.25, h) * sandiness);
    if (h < 0.05) mixColor(out, out, C.wetSand, smoothstep(0.05, -0.25, h));
    if (h < -0.4) mixColor(out, out, C.lakeBed, smoothstep(-0.4, -1.4, h));
  }
  return out;
}

/**
 * Builds the faceted terrain as 4×4 tiles (≈37.5 m each) so the GPU can skip tiles outside
 * the camera view. Lighting is faceted (low-poly look) while colours blend smoothly between
 * vertices, so paths and fields have soft edges.
 */
export function createTerrain(hf: Heightfield, material: Material, tilesPerSide = 4): Group {
  const group = new Group();
  group.name = 'terrain';
  const n = hf.n;
  const cells = n - 1;
  const perTile = Math.ceil(cells / tilesPerSide);
  const res = hf.res;

  // Colour per grid vertex (slope from central differences).
  const vertexColors = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const dx = (hf.at(i + 1, j) - hf.at(i - 1, j)) / (2 * res);
      const dz = (hf.at(i, j + 1) - hf.at(i, j - 1)) / (2 * res);
      const ny = 1 / Math.sqrt(1 + dx * dx + dz * dz);
      const c = terrainColor(-WORLD_HALF + i * res, -WORLD_HALF + j * res, hf.at(i, j), ny);
      vertexColors.set([c.r, c.g, c.b], (j * n + i) * 3);
    }
  }

  for (let tj = 0; tj < tilesPerSide; tj++) {
    for (let ti = 0; ti < tilesPerSide; ti++) {
      const i0 = ti * perTile;
      const j0 = tj * perTile;
      const i1 = Math.min(i0 + perTile, cells);
      const j1 = Math.min(j0 + perTile, cells);
      const quads = (i1 - i0) * (j1 - j0);
      const positions = new Float32Array(quads * 18);
      const colors = new Float32Array(quads * 18);
      let o = 0;
      const push = (i: number, j: number) => {
        positions[o] = -WORLD_HALF + i * res;
        positions[o + 1] = hf.at(i, j);
        positions[o + 2] = -WORLD_HALF + j * res;
        const k = (j * n + i) * 3;
        colors[o] = vertexColors[k]!;
        colors[o + 1] = vertexColors[k + 1]!;
        colors[o + 2] = vertexColors[k + 2]!;
        o += 3;
      };
      for (let j = j0; j < j1; j++) {
        for (let i = i0; i < i1; i++) {
          // Same split as Heightfield.sample(): (a, c, b) and (b, c, d).
          push(i, j);
          push(i, j + 1);
          push(i + 1, j);
          push(i + 1, j);
          push(i, j + 1);
          push(i + 1, j + 1);
        }
      }

      const geo = new BufferGeometry();
      geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
      geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      const mesh = new Mesh(geo, material);
      mesh.name = `terrain-${ti}-${tj}`;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
  }
  return group;
}
