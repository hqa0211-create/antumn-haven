import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  SphereGeometry,
} from 'three';
import type { BuildableId } from '../../data/buildings';
import { mergeParts, part } from '../../render/geometry';
import { buildHouse } from '../../world/props/house';

/**
 * Procedural low-poly models for everything the player builds. Each model is in local space:
 * origin at the centre of the footprint on the ground, front facing +z. `solid` is lit and
 * vertex-coloured, `glow` is unlit (windows, flames), and `moving` is a part that animates on
 * its own (a gate's door, a chest's lid), modelled around its hinge at `pivot`.
 */

export interface BuildableModel {
  readonly solid: BufferGeometry;
  readonly glow: BufferGeometry | null;
  readonly moving: {
    readonly geometry: BufferGeometry;
    readonly pivot: readonly [number, number, number];
  } | null;
}

const PLANK = [0xa8743f, 0x93633a, 0xb58149] as const;
const DARK = 0x5e3d25;
const IRON = 0x4a4440;

const box = (
  w: number,
  h: number,
  d: number,
  color: number,
  x: number,
  y: number,
  z: number,
  rot: readonly [number, number, number] = [0, 0, 0],
) => part(new BoxGeometry(w, h, d), color, { pos: [x, y, z], rot });

function woodenHouse(): BuildableModel {
  const g = buildHouse(
    { id: 'built', x: 0, z: 0, width: 5.0, depth: 4.4, rotY: 0, variant: 4 },
    -0.05,
  );
  return { solid: g.solid, glow: g.glow, moving: null };
}

function chickenCoop(): BuildableModel {
  const red = 0xb5482f;
  const redDark = 0x963a26;
  const trim = 0xf1e4c8;
  const bx = -0.3;
  const bz = -0.25;
  const W = 1.9;
  const D = 1.4;
  const floor = 0.5;
  const H = 1.15;
  const s: BufferGeometry[] = [];
  // Stilts and floor.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      s.push(
        box(
          0.12,
          floor + 0.05,
          0.12,
          DARK,
          bx + sx * (W / 2 - 0.1),
          floor / 2,
          bz + sz * (D / 2 - 0.1),
        ),
      );
  s.push(box(W + 0.1, 0.1, D + 0.1, 0x7a5236, bx, floor, bz));
  // Walls: vertical boards.
  const boards = 8;
  for (let i = 0; i < boards; i++) {
    const x = bx - W / 2 + (W / boards) * (i + 0.5);
    s.push(box(W / boards - 0.01, H, D, i % 2 ? red : redDark, x, floor + H / 2 + 0.05, bz));
  }
  // White corner trim and door frame.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      s.push(
        box(0.1, H + 0.04, 0.1, trim, bx + (sx * W) / 2, floor + H / 2 + 0.05, bz + (sz * D) / 2),
      );
  const doorX = bx - 0.45;
  s.push(box(0.56, 0.72, 0.05, trim, doorX, floor + 0.42, bz + D / 2 + 0.01));
  s.push(box(0.44, 0.62, 0.06, 0x3b2a1e, doorX, floor + 0.38, bz + D / 2 + 0.02));
  // Single-pitch roof, high at the back.
  const roofLen = D + 0.6;
  s.push(
    part(new BoxGeometry(W + 0.5, 0.1, roofLen), 0x6b4a32, {
      pos: [bx, floor + H + 0.3, bz],
      rot: [0.32, 0, 0],
    }),
  );
  for (let i = 0; i < 4; i++)
    s.push(
      part(new BoxGeometry(W + 0.52, 0.04, 0.06), 0x56392a, {
        pos: [bx, floor + H + 0.37 - i * 0.12, bz - 0.55 + i * 0.37],
        rot: [0.32, 0, 0],
      }),
    );
  // Gable triangles filled by boxes under the slope.
  for (const sx of [-1, 1])
    s.push(
      part(new BoxGeometry(0.06, 0.32, D), red, {
        pos: [bx + sx * (W / 2 - 0.03), floor + H + 0.18, bz],
        rot: [0.32, 0, 0],
      }),
    );
  // Ramp with cleats.
  const rampLen = 0.95;
  s.push(
    part(new BoxGeometry(0.42, 0.05, rampLen), 0x9a6a3c, {
      pos: [doorX, floor * 0.5, bz + D / 2 + rampLen * 0.42],
      rot: [0.58, 0, 0],
    }),
  );
  for (let i = 0; i < 4; i++)
    s.push(
      part(new BoxGeometry(0.42, 0.04, 0.04), DARK, {
        pos: [doorX, floor * 0.5 + 0.2 - i * 0.12, bz + D / 2 + 0.12 + i * 0.2],
        rot: [0.58, 0, 0],
      }),
    );
  // Nesting box on the side, with its own little lid.
  s.push(box(0.5, 0.5, 0.95, redDark, bx + W / 2 + 0.25, floor + 0.35, bz));
  s.push(
    part(new BoxGeometry(0.6, 0.06, 1.05), 0x6b4a32, {
      pos: [bx + W / 2 + 0.27, floor + 0.64, bz],
      rot: [0, 0, -0.35],
    }),
  );
  // Straw peeking out of the door.
  s.push(box(0.4, 0.05, 0.25, 0xe2c26a, doorX, floor + 0.08, bz + D / 2 - 0.05));
  // A little round window (lit).
  const glow = mergeParts([
    part(new CylinderGeometry(0.14, 0.14, 0.05, 10), 0xf7c66d, {
      pos: [bx + 0.45, floor + 0.75, bz + D / 2 + 0.02],
      rot: [Math.PI / 2, 0, 0],
    }),
  ]);
  s.push(
    part(new CylinderGeometry(0.18, 0.18, 0.04, 10), trim, {
      pos: [bx + 0.45, floor + 0.75, bz + D / 2 + 0.005],
      rot: [Math.PI / 2, 0, 0],
    }),
  );
  return { solid: mergeParts(s), glow, moving: null };
}

function storageChest(): BuildableModel {
  const s: BufferGeometry[] = [];
  const W = 0.95;
  const D = 0.6;
  const H = 0.46;
  for (let i = 0; i < 3; i++)
    s.push(box(W, H / 3 - 0.01, D, PLANK[i % 3]!, 0, (H / 3) * (i + 0.5), 0));
  for (const x of [-W / 2 + 0.12, W / 2 - 0.12])
    s.push(box(0.06, H + 0.01, D + 0.02, IRON, x, H / 2, 0));
  s.push(box(W + 0.02, 0.06, D + 0.02, DARK, 0, 0.03, 0));
  // Lid around a hinge at the back top edge.
  const lid = mergeParts([
    box(W + 0.02, 0.1, D + 0.02, 0x9a6a3c, 0, 0.05, D / 2),
    part(
      new CylinderGeometry(D / 2 + 0.01, D / 2 + 0.01, W + 0.02, 10, 1, false, 0, Math.PI),
      0xb58149,
      {
        pos: [0, 0.1, D / 2],
        rot: [0, 0, Math.PI / 2],
        scale: [0.45, 1, 1],
      },
    ),
    box(0.06, 0.24, D + 0.04, IRON, -W / 2 + 0.12, 0.13, D / 2),
    box(0.06, 0.24, D + 0.04, IRON, W / 2 - 0.12, 0.13, D / 2),
    box(0.14, 0.16, 0.04, 0xd9b44a, 0, 0.02, D + 0.02),
  ]);
  return { solid: mergeParts(s), glow: null, moving: { geometry: lid, pivot: [0, H, -D / 2] } };
}

function fencePosts(height: number): BufferGeometry[] {
  return [-1, 1].map((sx) => box(0.15, height, 0.15, DARK, sx * 1.0, height / 2 - 0.05, 0));
}

function fence(): BuildableModel {
  const s = fencePosts(1.1);
  for (const [y, c] of [
    [0.42, 0xa8743f],
    [0.8, 0xb58149],
  ] as const)
    s.push(box(2.0, 0.11, 0.07, c, 0, y, 0));
  s.push(box(0.08, 0.95, 0.06, 0x93633a, 0, 0.45, 0.03));
  return { solid: mergeParts(s), glow: null, moving: null };
}

function fenceGate(): BuildableModel {
  const s = fencePosts(1.25);
  for (const sx of [-1, 1])
    s.push(
      part(new ConeGeometry(0.12, 0.14, 4), DARK, { pos: [sx, 1.27, 0], rot: [0, Math.PI / 4, 0] }),
    );
  // The door hinges on the west post; it spans local x 0..1.8 from the hinge.
  const L = 1.8;
  const door = mergeParts([
    box(L, 0.1, 0.06, 0xb58149, L / 2, 0.3, 0),
    box(L, 0.1, 0.06, 0xb58149, L / 2, 0.85, 0),
    part(new BoxGeometry(0.07, Math.hypot(L - 0.1, 0.55), 0.05), 0x93633a, {
      pos: [L / 2, 0.575, 0.01],
      rot: [0, 0, Math.atan2(L - 0.1, 0.55)],
    }),
    ...[0.12, 0.6, 1.2, 1.7].map((x) => box(0.09, 0.85, 0.05, 0xa8743f, x, 0.58, -0.02)),
    box(0.1, 0.06, 0.08, IRON, 0.05, 0.3, 0),
    box(0.1, 0.06, 0.08, IRON, 0.05, 0.85, 0),
  ]);
  return { solid: mergeParts(s), glow: null, moving: { geometry: door, pivot: [-0.92, 0.08, 0] } };
}

function lampPost(): BuildableModel {
  const solid = mergeParts([
    part(new CylinderGeometry(0.2, 0.24, 0.16, 8), 0x8b8175, { pos: [0, 0.08, 0] }),
    box(0.12, 2.1, 0.12, 0x3b2a1e, 0, 1.1, 0),
    box(0.56, 0.06, 0.06, 0x3b2a1e, 0.22, 2.08, 0),
    part(new BoxGeometry(0.05, 0.22, 0.05), 0x3b2a1e, { pos: [0.1, 1.96, 0], rot: [0, 0, 0.8] }),
    part(new ConeGeometry(0.2, 0.16, 4), 0x2e2219, {
      pos: [0.44, 1.93, 0],
      rot: [0, Math.PI / 4, 0],
    }),
    box(0.22, 0.04, 0.22, 0x2e2219, 0.44, 1.52, 0),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) => box(0.03, 0.3, 0.03, 0x2e2219, 0.44 + sx * 0.1, 1.68, sz * 0.1)),
    ),
  ]);
  const glow = mergeParts([
    part(new BoxGeometry(0.18, 0.26, 0.18), 0xffcf73, { pos: [0.44, 1.68, 0] }),
  ]);
  return { solid, glow, moving: null };
}

function pumpkinLantern(): BuildableModel {
  const solid = mergeParts([
    part(
      new SphereGeometry(0.32, 14, 9),
      (x, _y, z) => {
        const a = Math.atan2(z, x);
        return Math.cos(a * 8) > 0.4 ? 0xd9661c : 0xe9792a;
      },
      { pos: [0, 0.27, 0], scale: [1.08, 0.8, 1.08] },
    ),
    part(new CylinderGeometry(0.035, 0.05, 0.14, 6), 0x5e7a2e, {
      pos: [0.02, 0.56, 0],
      rot: [0, 0, -0.25],
    }),
    part(new SphereGeometry(0.09, 6, 4), 0x78a347, {
      pos: [-0.08, 0.53, 0.04],
      scale: [1.4, 0.3, 1],
    }),
    // A bed of straw.
    part(new CylinderGeometry(0.36, 0.4, 0.05, 10), 0xd9b75e, { pos: [0, 0.025, 0] }),
  ]);
  // The carved face, glowing from the candle inside.
  const faceZ = 0.33;
  const glow = mergeParts([
    part(new ConeGeometry(0.06, 0.09, 3), 0xffc35a, {
      pos: [-0.11, 0.33, faceZ],
      rot: [Math.PI / 2, 0, 0],
      scale: [1, 1, 0.3],
    }),
    part(new ConeGeometry(0.06, 0.09, 3), 0xffc35a, {
      pos: [0.11, 0.33, faceZ],
      rot: [Math.PI / 2, 0, 0],
      scale: [1, 1, 0.3],
    }),
    part(new ConeGeometry(0.04, 0.06, 3), 0xffd27a, {
      pos: [0, 0.25, faceZ + 0.01],
      rot: [Math.PI / 2, 0, 0],
      scale: [1, 1, 0.3],
    }),
    part(new BoxGeometry(0.26, 0.05, 0.03), 0xffb848, { pos: [0, 0.16, faceZ - 0.01] }),
    part(new BoxGeometry(0.05, 0.05, 0.03), 0xffb848, { pos: [-0.08, 0.19, faceZ - 0.005] }),
    part(new BoxGeometry(0.05, 0.05, 0.03), 0xffb848, { pos: [0.08, 0.19, faceZ - 0.005] }),
  ]);
  return { solid, glow, moving: null };
}

function bench(): BuildableModel {
  const s: BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) s.push(box(1.6, 0.05, 0.12, PLANK[i]!, 0, 0.46, -0.12 + i * 0.14));
  for (let i = 0; i < 2; i++)
    s.push(
      part(new BoxGeometry(1.6, 0.11, 0.04), PLANK[(i + 1) % 3]!, {
        pos: [0, 0.68 + i * 0.17, -0.22],
        rot: [-0.18, 0, 0],
      }),
    );
  for (const sx of [-1, 1]) {
    s.push(box(0.07, 0.44, 0.07, DARK, sx * 0.68, 0.22, 0.12));
    s.push(box(0.07, 0.95, 0.07, DARK, sx * 0.68, 0.47, -0.2));
    s.push(box(0.07, 0.05, 0.42, DARK, sx * 0.72, 0.66, -0.02));
    s.push(box(0.07, 0.17, 0.05, DARK, sx * 0.72, 0.57, 0.16));
  }
  return { solid: mergeParts(s), glow: null, moving: null };
}

function picnicTable(): BuildableModel {
  const s: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) s.push(box(1.9, 0.05, 0.19, PLANK[i % 3]!, 0, 0.76, -0.3 + i * 0.2));
  for (const sz of [-1, 1]) s.push(box(1.9, 0.05, 0.28, PLANK[(sz + 2) % 3]!, 0, 0.45, sz * 0.7));
  for (const sx of [-0.7, 0.7]) {
    for (const sz of [-1, 1])
      s.push(
        part(new BoxGeometry(0.08, 0.9, 0.08), DARK, {
          pos: [sx, 0.38, sz * 0.27],
          rot: [sz * 0.5, 0, 0],
        }),
      );
    s.push(box(0.08, 0.06, 1.68, DARK, sx, 0.4, 0));
    s.push(box(0.08, 0.05, 0.7, DARK, sx, 0.72, 0));
  }
  // A little harvest centrepiece.
  s.push(
    part(new SphereGeometry(0.12, 8, 6), 0xe9792a, { pos: [0.3, 0.86, 0], scale: [1.1, 0.8, 1.1] }),
  );
  s.push(part(new CylinderGeometry(0.06, 0.05, 0.16, 8), 0xf1e4c8, { pos: [-0.2, 0.86, 0.05] }));
  return { solid: mergeParts(s), glow: null, moving: null };
}

function chair(): BuildableModel {
  const s: BufferGeometry[] = [];
  s.push(box(0.48, 0.05, 0.46, 0xa8743f, 0, 0.45, 0));
  s.push(box(0.42, 0.06, 0.4, 0xb8503a, 0, 0.5, 0.01));
  for (const sx of [-1, 1]) {
    s.push(box(0.05, 0.45, 0.05, DARK, sx * 0.2, 0.22, 0.19));
    s.push(box(0.05, 0.98, 0.05, DARK, sx * 0.2, 0.49, -0.2));
  }
  for (let i = 0; i < 3; i++) s.push(box(0.4, 0.07, 0.03, PLANK[i]!, 0, 0.66 + i * 0.12, -0.2));
  return { solid: mergeParts(s), glow: null, moving: null };
}

function planter(): BuildableModel {
  const s: BufferGeometry[] = [];
  for (let i = 0; i < 2; i++) s.push(box(1.2, 0.18, 0.42, PLANK[i]!, 0, 0.1 + i * 0.19, 0));
  for (const sx of [-1, 1]) s.push(box(0.07, 0.42, 0.46, DARK, sx * 0.58, 0.21, 0));
  s.push(box(1.12, 0.04, 0.36, 0x5a3820, 0, 0.38, 0));
  const flowers = [0xe0562f, 0xf2b43a, 0xc2405c, 0xf08a3c, 0xe9d35a];
  for (let i = 0; i < 9; i++) {
    const x = -0.48 + i * 0.12;
    const z = (i % 2 ? 0.08 : -0.08) + (i % 3) * 0.02;
    const h = 0.5 + (i % 3) * 0.06;
    s.push(box(0.025, h - 0.38, 0.025, 0x4f7a32, x, (h + 0.38) / 2, z));
    s.push(part(new SphereGeometry(0.06, 6, 4), flowers[i % flowers.length]!, { pos: [x, h, z] }));
    s.push(
      part(new SphereGeometry(0.05, 5, 3), 0x5f9a3a, {
        pos: [x + 0.04, 0.44, z],
        scale: [1.4, 0.5, 1],
      }),
    );
  }
  return { solid: mergeParts(s), glow: null, moving: null };
}

const BUILDERS: Readonly<Record<BuildableId, () => BuildableModel>> = {
  woodenHouse,
  chickenCoop,
  storageChest,
  fence,
  fenceGate,
  lampPost,
  pumpkinLantern,
  bench,
  picnicTable,
  chair,
  planter,
};

export function buildableModel(type: BuildableId): BuildableModel {
  return BUILDERS[type]();
}

/** One merged geometry with every part at rest (for the placement preview). */
export function previewGeometry(model: BuildableModel): BufferGeometry {
  const parts: BufferGeometry[] = [model.solid.clone()];
  if (model.glow) parts.push(model.glow.clone());
  if (model.moving) {
    const [px, py, pz] = model.moving.pivot;
    parts.push(model.moving.geometry.clone().translate(px, py, pz));
  }
  return mergeParts(parts);
}
