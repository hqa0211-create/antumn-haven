import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  Matrix4,
  SphereGeometry,
} from 'three';
import { mergeParts, part } from '../../render/geometry';

/**
 * The village market stall and its merchant. Local frame: +z faces the customer; origin on the
 * ground at the stall's centre.
 */

const WOOD = 0xa8743f;
const DARK = 0x5e3d25;
const STRIPE_A = 0xc8503a;
const STRIPE_B = 0xf3e4c4;

const place = (g: BufferGeometry, x: number, y: number, z: number, rotY: number) =>
  g.applyMatrix4(new Matrix4().makeRotationY(rotY).setPosition(x, y, z));

export function buildMarketStall(
  x: number,
  y: number,
  z: number,
  rotY: number,
): { solid: BufferGeometry; glow: BufferGeometry } {
  const s: BufferGeometry[] = [];
  // Counter: a plank box with a darker top.
  s.push(part(new BoxGeometry(3.2, 0.95, 0.8), WOOD, { pos: [0, 0.48, 0.7] }));
  s.push(part(new BoxGeometry(3.36, 0.08, 0.95), DARK, { pos: [0, 0.99, 0.7] }));
  for (let i = 0; i < 6; i++)
    s.push(
      part(new BoxGeometry(0.03, 0.85, 0.02), 0x8a5a32, { pos: [-1.35 + i * 0.54, 0.47, 1.11] }),
    );
  // Posts.
  for (const [px, pz, h] of [
    [-1.6, 1.08, 2.45],
    [1.6, 1.08, 2.45],
    [-1.6, -1.25, 2.85],
    [1.6, -1.25, 2.85],
  ] as const)
    s.push(part(new BoxGeometry(0.16, h, 0.16), DARK, { pos: [px, h / 2, pz] }));
  // Striped awning, sloping down to the front, with a scalloped valance.
  const stripes = 8;
  for (let i = 0; i < stripes; i++) {
    const w = 3.7 / stripes;
    s.push(
      part(new BoxGeometry(w, 0.07, 2.9), i % 2 ? STRIPE_A : STRIPE_B, {
        pos: [-1.85 + w * (i + 0.5), 2.7, -0.08],
        rot: [0.15, 0, 0],
      }),
    );
    s.push(
      part(new ConeGeometry(w * 0.5, 0.26, 4, 1), i % 2 ? STRIPE_A : STRIPE_B, {
        pos: [-1.85 + w * (i + 0.5), 2.35, 1.34],
        rot: [Math.PI, Math.PI / 4, 0],
      }),
    );
  }
  // Back shelf with jars and a sack.
  s.push(part(new BoxGeometry(3.0, 0.08, 0.45), WOOD, { pos: [0, 1.25, -1.15] }));
  s.push(part(new BoxGeometry(3.0, 0.08, 0.45), WOOD, { pos: [0, 0.7, -1.15] }));
  for (let i = 0; i < 6; i++)
    s.push(
      part(new CylinderGeometry(0.09, 0.09, 0.22, 8), [0xe0a040, 0xb8433a, 0x8a5aa8][i % 3]!, {
        pos: [-1.2 + i * 0.48, 1.4, -1.15],
      }),
    );
  s.push(
    part(new SphereGeometry(0.32, 8, 6), 0xd8c08c, { pos: [1.15, 0.3, -1.05], scale: [1, 0.9, 1] }),
  );
  // Produce on the counter: crates of pumpkins, apples and corn.
  const crate = (cx: number, color: number, round: boolean) => {
    s.push(part(new BoxGeometry(0.85, 0.22, 0.6), 0x93633a, { pos: [cx, 1.14, 0.7] }));
    for (let i = 0; i < 6; i++) {
      const ox = cx - 0.28 + (i % 3) * 0.28;
      const oz = 0.56 + Math.floor(i / 3) * 0.28;
      s.push(
        round
          ? part(new IcosahedronGeometry(0.13, 0), color, { pos: [ox, 1.3, oz] })
          : part(new CylinderGeometry(0.06, 0.07, 0.3, 6), color, {
              pos: [ox, 1.3, oz],
              rot: [Math.PI / 2, 0, 0.4],
            }),
      );
    }
  };
  crate(-1.05, 0xe07a2a, true);
  crate(0.05, 0xc23b2b, true);
  crate(1.1, 0xe8c34a, false);
  // A big pumpkin and a hay bale out front, and a hanging sign.
  s.push(
    part(new SphereGeometry(0.34, 10, 8), 0xe07a2a, {
      pos: [-1.95, 0.3, 1.3],
      scale: [1, 0.75, 1],
    }),
  );
  s.push(part(new CylinderGeometry(0.04, 0.05, 0.16, 5), 0x4a6a2a, { pos: [-1.95, 0.6, 1.3] }));
  s.push(
    part(new BoxGeometry(0.9, 0.5, 0.55), 0xd9b25a, { pos: [2.1, 0.25, 1.05], rot: [0, 0.3, 0] }),
  );
  s.push(part(new BoxGeometry(1.3, 0.42, 0.06), 0x7a5236, { pos: [0, 2.05, 1.2] }));
  s.push(part(new BoxGeometry(1.1, 0.26, 0.02), 0xf1e4c8, { pos: [0, 2.05, 1.24] }));
  for (const sx of [-0.4, 0.4])
    s.push(part(new BoxGeometry(0.03, 0.22, 0.03), DARK, { pos: [sx, 2.35, 1.2] }));

  // Lantern hanging from the front post.
  const glow = [part(new BoxGeometry(0.16, 0.22, 0.16), 0xffc878, { pos: [1.6, 1.95, 1.3] })];
  s.push(part(new BoxGeometry(0.22, 0.04, 0.22), 0x3a3230, { pos: [1.6, 2.08, 1.3] }));
  s.push(part(new BoxGeometry(0.04, 0.04, 0.22), 0x3a3230, { pos: [1.6, 2.2, 1.2] }));

  return {
    solid: place(mergeParts(s), x, y, z, rotY),
    glow: place(mergeParts(glow), x, y, z, rotY),
  };
}

/** Where the stall's lantern hangs (local), for night lighting. */
export const MARKET_LANTERN_LOCAL = [1.6, 1.95, 1.3] as const;

/** The merchant: a cheerful figure in an apron and a wide hat (origin at the feet). */
export function buildMerchant(): BufferGeometry {
  return mergeParts([
    part(new CylinderGeometry(0.1, 0.1, 0.7, 6), 0x3e4a5c, { pos: [-0.11, 0.35, 0] }),
    part(new CylinderGeometry(0.1, 0.1, 0.7, 6), 0x3e4a5c, { pos: [0.11, 0.35, 0] }),
    part(new CylinderGeometry(0.27, 0.3, 0.78, 8), 0x5f8a4a, { pos: [0, 1.06, 0] }),
    part(new BoxGeometry(0.42, 0.6, 0.04), 0xf1e4c8, { pos: [0, 0.98, 0.27] }),
    part(new CylinderGeometry(0.08, 0.08, 0.6, 6), 0x5f8a4a, {
      pos: [-0.33, 1.1, 0.08],
      rot: [0.5, 0, 0.25],
    }),
    part(new CylinderGeometry(0.08, 0.08, 0.6, 6), 0x5f8a4a, {
      pos: [0.33, 1.1, 0.08],
      rot: [0.5, 0, -0.25],
    }),
    part(new SphereGeometry(0.07, 6, 5), 0xe8b48c, { pos: [-0.38, 0.86, 0.28] }),
    part(new SphereGeometry(0.07, 6, 5), 0xe8b48c, { pos: [0.38, 0.86, 0.28] }),
    part(new SphereGeometry(0.22, 10, 8), 0xe8b48c, { pos: [0, 1.66, 0] }),
    part(new SphereGeometry(0.05, 6, 4), 0xd77a5a, { pos: [0, 1.64, 0.22] }),
    part(new BoxGeometry(0.05, 0.04, 0.02), 0x2a1d16, { pos: [-0.08, 1.71, 0.2] }),
    part(new BoxGeometry(0.05, 0.04, 0.02), 0x2a1d16, { pos: [0.08, 1.71, 0.2] }),
    part(new SphereGeometry(0.16, 8, 6), 0x8a5a3a, {
      pos: [0, 1.56, 0.12],
      scale: [1.1, 0.6, 0.8],
    }),
    part(new CylinderGeometry(0.46, 0.46, 0.04, 14), 0xc9a25a, { pos: [0, 1.85, 0] }),
    part(new CylinderGeometry(0.2, 0.24, 0.24, 12), 0xc9a25a, { pos: [0, 1.97, 0] }),
    part(new CylinderGeometry(0.245, 0.245, 0.06, 12), 0xb8433a, { pos: [0, 1.9, 0] }),
  ]);
}
