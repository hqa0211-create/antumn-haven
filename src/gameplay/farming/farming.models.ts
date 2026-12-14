import {
  type BufferGeometry,
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  SphereGeometry,
} from 'three';
import { createRng, type Rng } from '../../core/rng';
import { CROP_STAGES } from '../../data/crops';
import type { CropId } from '../../data/items';
import { mergeParts, part } from '../../render/geometry';

/**
 * Stylized low-poly crop models: six crops × four growth stages (seedling, young, growing,
 * ready), plus the tilled-soil plot. Built from primitives with vertex colours like the rest
 * of the valley; each fits a 1 m plot. Placeholders behind a stable API (`cropGeometry`).
 */

const LEAF = 0x5e9e3a;
const LEAF_DARK = 0x3f7a30;
const LEAF_LIGHT = 0x8cc04e;
const STEM = 0x6e8f34;
const SOIL_MOUND = 0x5a3820;

type Parts = BufferGeometry[];

/** A flat, pointed leaf lying along +x from the origin, tilted up by `lift`. */
function leaf(
  p: Parts,
  len: number,
  width: number,
  color: number,
  at: readonly [number, number, number],
  yaw: number,
  lift: number,
): void {
  p.push(
    part(new ConeGeometry(width, len, 4), color, {
      pos: [
        at[0] + Math.cos(yaw) * Math.cos(lift) * len * 0.5,
        at[1] + Math.sin(lift) * len * 0.5,
        at[2] - Math.sin(yaw) * Math.cos(lift) * len * 0.5,
      ],
      rot: [0, yaw, -Math.PI / 2 + lift],
      scale: [1, 1, 0.25],
    }),
  );
}

/** A thin upright blade/frond. */
function blade(
  p: Parts,
  h: number,
  w: number,
  color: number,
  x: number,
  z: number,
  lean: number,
  yaw: number,
): void {
  p.push(
    part(new ConeGeometry(w, h, 3), color, {
      pos: [
        x + Math.sin(lean) * h * 0.5 * Math.cos(yaw),
        h / 2,
        z + Math.sin(lean) * h * 0.5 * Math.sin(yaw),
      ],
      rot: [Math.sin(yaw) * lean, 0, -Math.cos(yaw) * lean],
    }),
  );
}

function mound(p: Parts, r = 0.16): void {
  p.push(
    part(new SphereGeometry(r, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), SOIL_MOUND, {
      pos: [0, 0, 0],
      scale: [1, 0.35, 1],
    }),
  );
}

function sprout(p: Parts, color = LEAF_LIGHT): void {
  mound(p, 0.11);
  p.push(part(new CylinderGeometry(0.012, 0.016, 0.1, 4), STEM, { pos: [0, 0.05, 0] }));
  leaf(p, 0.09, 0.035, color, [0, 0.09, 0], 0.3, 0.5);
  leaf(p, 0.09, 0.035, color, [0, 0.09, 0], 0.3 + Math.PI, 0.5);
}

function ribbedGourd(
  p: Parts,
  r: number,
  a: number,
  b: number,
  at: readonly [number, number, number],
): void {
  const g = new SphereGeometry(r, 12, 8);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const k = 1 + Math.cos(Math.atan2(z, x) * 8) * 0.07;
    pos.setXYZ(i, x * k, pos.getY(i) * 0.74, z * k);
  }
  const ca = new Color(a);
  const cb = new Color(b);
  const c = new Color();
  p.push(
    part(
      g,
      (x, _y, z) =>
        c
          .copy(cb)
          .lerp(ca, Math.cos(Math.atan2(z, x) * 8) * 0.5 + 0.5)
          .getHex(),
      { pos: at },
    ),
  );
  p.push(
    part(new CylinderGeometry(0.025, 0.035, r * 0.45, 5), 0x5d6a2c, {
      pos: [at[0], at[1] + r * 0.8, at[2]],
      rot: [0.2, 0, 0.2],
    }),
  );
}

type Builder = (p: Parts, stage: number, rng: Rng) => void;

const BUILDERS: Record<CropId, Builder> = {
  carrot(p, stage, rng) {
    if (stage === 0) return sprout(p);
    mound(p, 0.14);
    const n = [0, 4, 6, 8][stage]!;
    const h = [0, 0.16, 0.28, 0.36][stage]!;
    for (let i = 0; i < n; i++) {
      const yaw = (i / n) * Math.PI * 2 + rng() * 0.4;
      blade(
        p,
        h * (0.8 + rng() * 0.4),
        0.03,
        i % 2 ? LEAF : LEAF_LIGHT,
        0,
        0,
        0.35 + rng() * 0.25,
        yaw,
      );
    }
    if (stage === 3) {
      p.push(part(new CylinderGeometry(0.075, 0.06, 0.09, 8), 0xf07a24, { pos: [0, 0.02, 0] }));
      p.push(part(new CylinderGeometry(0.06, 0.07, 0.02, 8), 0xf7963c, { pos: [0, 0.07, 0] }));
    }
  },
  potato(p, stage, rng) {
    if (stage === 0) return sprout(p, LEAF);
    mound(p, 0.18);
    const n = [0, 4, 7, 9][stage]!;
    const spread = [0, 0.08, 0.14, 0.17][stage]!;
    const h = [0, 0.1, 0.2, 0.26][stage]!;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng();
      const r = spread * (0.4 + rng() * 0.6);
      p.push(
        part(new IcosahedronGeometry(0.07 + stage * 0.015, 0), i % 3 ? LEAF_DARK : LEAF, {
          pos: [Math.cos(a) * r, h * (0.6 + rng() * 0.5), Math.sin(a) * r],
          scale: [1.2, 0.7, 1.1],
        }),
      );
    }
    if (stage === 3) {
      for (let i = 0; i < 4; i++) {
        const a = rng() * Math.PI * 2;
        p.push(
          part(new IcosahedronGeometry(0.03, 0), 0xf6f2e6, {
            pos: [Math.cos(a) * 0.1, 0.34, Math.sin(a) * 0.1],
          }),
        );
        p.push(
          part(new IcosahedronGeometry(0.012, 0), 0xf2c443, {
            pos: [Math.cos(a) * 0.1, 0.36, Math.sin(a) * 0.1],
          }),
        );
      }
      p.push(
        part(new IcosahedronGeometry(0.075, 1), 0xb5824a, {
          pos: [0.2, 0.02, 0.08],
          scale: [1.2, 0.8, 1],
        }),
      );
      p.push(
        part(new IcosahedronGeometry(0.065, 1), 0xc0905a, {
          pos: [-0.12, 0.02, 0.2],
          scale: [1.1, 0.8, 1],
        }),
      );
    }
  },
  pumpkin(p, stage, rng) {
    if (stage === 0) return sprout(p);
    mound(p, 0.16);
    const n = [0, 2, 4, 5][stage]!;
    const size = [0, 0.1, 0.15, 0.17][stage]!;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng() * 0.5;
      const r = 0.12 + stage * 0.07;
      p.push(
        part(new CylinderGeometry(size, size * 0.9, 0.02, 7), i % 2 ? LEAF : LEAF_DARK, {
          pos: [Math.cos(a) * r, 0.1 + rng() * 0.06, Math.sin(a) * r],
          rot: [(rng() - 0.5) * 0.5, 0, (rng() - 0.5) * 0.5],
        }),
      );
      p.push(
        part(new CylinderGeometry(0.01, 0.01, r, 4), STEM, {
          pos: [Math.cos(a) * r * 0.5, 0.07, Math.sin(a) * r * 0.5],
          rot: [0, -a, Math.PI / 2 - 0.3],
        }),
      );
    }
    if (stage === 2) ribbedGourd(p, 0.11, 0x7fa646, 0x5e8a34, [0.05, 0.08, -0.05]);
    if (stage === 3) ribbedGourd(p, 0.27, 0xef8a2e, 0xc2561b, [0, 0.19, 0]);
  },
  wheat(p, stage, rng) {
    if (stage === 0) {
      mound(p, 0.12);
      for (let i = 0; i < 5; i++)
        blade(
          p,
          0.1,
          0.012,
          LEAF_LIGHT,
          (rng() - 0.5) * 0.25,
          (rng() - 0.5) * 0.25,
          rng() * 0.3,
          rng() * 6,
        );
      return;
    }
    const h = [0, 0.26, 0.5, 0.72][stage]!;
    const stalk = stage === 3 ? 0xd9b24a : stage === 2 ? 0x9cb84a : LEAF_LIGHT;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const x = (rng() - 0.5) * 0.55;
      const z = (rng() - 0.5) * 0.55;
      const hh = h * (0.8 + rng() * 0.35);
      const lean = rng() * 0.18;
      const yaw = rng() * 6.28;
      p.push(
        part(new CylinderGeometry(0.008, 0.014, hh, 3), stalk, {
          pos: [
            x + Math.sin(lean) * hh * 0.5 * Math.cos(yaw),
            hh / 2,
            z + Math.sin(lean) * hh * 0.5 * Math.sin(yaw),
          ],
          rot: [Math.sin(yaw) * lean, 0, -Math.cos(yaw) * lean],
        }),
      );
      if (stage >= 2) {
        const top: [number, number, number] = [
          x + Math.sin(lean) * hh * Math.cos(yaw),
          hh,
          z + Math.sin(lean) * hh * Math.sin(yaw),
        ];
        p.push(
          part(new ConeGeometry(0.03, 0.13, 5), stage === 3 ? 0xf0cf6c : 0xb3c95a, {
            pos: [top[0], top[1] + 0.04, top[2]],
            rot: [Math.PI, 0, 0],
            scale: [1, 1, 0.8],
          }),
        );
      }
      if (i % 3 === 0) blade(p, hh * 0.5, 0.012, stage === 3 ? 0xc9a040 : LEAF, x, z, 0.5, yaw);
    }
  },
  strawberry(p, stage, rng) {
    if (stage === 0) return sprout(p, LEAF);
    mound(p, 0.15);
    const n = [0, 3, 6, 7][stage]!;
    for (let i = 0; i < n; i++) {
      const yaw = (i / n) * Math.PI * 2 + rng() * 0.3;
      leaf(p, 0.13 + stage * 0.02, 0.06, i % 2 ? LEAF : LEAF_DARK, [0, 0.04, 0], yaw, 0.35);
    }
    if (stage >= 2) {
      for (let i = 0; i < (stage === 2 ? 3 : 1); i++) {
        const a = rng() * 6.28;
        const at: [number, number, number] = [Math.cos(a) * 0.1, 0.15, Math.sin(a) * 0.1];
        for (let k = 0; k < 5; k++) {
          const b = (k / 5) * Math.PI * 2;
          p.push(
            part(new IcosahedronGeometry(0.022, 0), 0xfbf8f0, {
              pos: [at[0] + Math.cos(b) * 0.025, at[1], at[2] + Math.sin(b) * 0.025],
              scale: [1, 0.4, 1],
            }),
          );
        }
        p.push(
          part(new IcosahedronGeometry(0.014, 0), 0xf2c443, { pos: [at[0], at[1] + 0.008, at[2]] }),
        );
      }
    }
    if (stage === 3) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + rng() * 0.5;
        const r = 0.13 + rng() * 0.08;
        const at: [number, number, number] = [
          Math.cos(a) * r,
          0.06 + rng() * 0.04,
          Math.sin(a) * r,
        ];
        p.push(part(new ConeGeometry(0.045, 0.09, 6), 0xd6283c, { pos: at, rot: [Math.PI, 0, 0] }));
        p.push(part(new ConeGeometry(0.035, 0.02, 5), LEAF, { pos: [at[0], at[1] + 0.05, at[2]] }));
      }
    }
  },
  corn(p, stage, rng) {
    if (stage === 0) return sprout(p, LEAF);
    const h = [0, 0.32, 0.85, 1.45][stage]!;
    mound(p, 0.13);
    p.push(
      part(new CylinderGeometry(0.022, 0.04, h, 5), stage === 3 ? 0x8fa848 : STEM, {
        pos: [0, h / 2, 0],
      }),
    );
    const leaves = [0, 3, 5, 7][stage]!;
    for (let i = 0; i < leaves; i++) {
      const y = h * (0.15 + (i / leaves) * 0.7);
      const len = (0.22 + stage * 0.08) * (1 - (i / leaves) * 0.4);
      leaf(
        p,
        len,
        0.045,
        i % 2 ? LEAF : LEAF_DARK,
        [0, y, 0],
        (i * 2.4) % 6.28,
        -0.25 + rng() * 0.2,
      );
    }
    if (stage === 3) {
      for (const [side, y] of [
        [0.4, 0.62],
        [-2.6, 0.78],
      ] as const) {
        const at: [number, number, number] = [Math.cos(side) * 0.07, h * y, -Math.sin(side) * 0.07];
        p.push(
          part(new CylinderGeometry(0.045, 0.05, 0.2, 7), 0xf2c443, {
            pos: at,
            rot: [0, -side, -0.35],
          }),
        );
        p.push(
          part(new ConeGeometry(0.06, 0.24, 5), 0x9cbf54, {
            pos: [at[0], at[1] - 0.03, at[2]],
            rot: [0, -side, -0.35],
            scale: [1, 1, 0.7],
          }),
        );
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        p.push(
          part(new ConeGeometry(0.01, 0.18, 3), 0xe8c25a, {
            pos: [Math.cos(a) * 0.04, h + 0.06, Math.sin(a) * 0.04],
            rot: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6],
          }),
        );
      }
      // Tassel sits on top of the stalk.
      p.push(part(new ConeGeometry(0.03, 0.12, 4), 0xe8c25a, { pos: [0, h + 0.05, 0] }));
    }
  },
};

export function cropGeometry(crop: CropId, stage: number): BufferGeometry {
  const rng = createRng(crop.length * 131 + stage * 17 + 3);
  const p: Parts = [];
  BUILDERS[crop](p, Math.min(Math.max(stage, 0), CROP_STAGES - 1), rng);
  return mergeParts(p);
}

/** Tilled plot: a dark soil bed with three furrow ridges. */
export function soilGeometry(): BufferGeometry {
  const parts: Parts = [part(new BoxGeometry(0.96, 0.08, 0.96), 0x5e3b22, { pos: [0, 0.0, 0] })];
  for (const z of [-0.3, 0, 0.3]) {
    parts.push(
      part(new CylinderGeometry(0.1, 0.1, 0.9, 6, 1), 0x7a4f2e, {
        pos: [0, 0.04, z],
        rot: [0, 0, Math.PI / 2],
        scale: [1, 1, 0.55],
      }),
    );
  }
  return mergeParts(parts);
}
