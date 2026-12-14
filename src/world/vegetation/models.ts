import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  OctahedronGeometry,
  SphereGeometry,
} from 'three';
import { createRng, type Rng } from '../../core/rng';
import { jitter, mergeParts, part } from '../../render/geometry';
import type { TreeSpecies } from '../scatter';

/**
 * Procedural low-poly models for the valley's vegetation and small props. Every model is a single
 * merged, vertex-coloured geometry so it can be drawn with instancing. Colours are designed in a
 * bright base tone; per-instance tints add variety.
 *
 * LOD 0 = close-up detail, LOD 1 = distant (fewer triangles).
 */

const grad = (bottom: number, top: number, y0: number, y1: number, rng?: Rng) => {
  const a = new Color(bottom);
  const b = new Color(top);
  const c = new Color();
  return (_x: number, y: number) => {
    const t = Math.min(Math.max((y - y0) / (y1 - y0), 0), 1);
    c.copy(a).lerp(b, t);
    if (rng) c.multiplyScalar(0.92 + rng() * 0.16);
    return c.getHex();
  };
};

function blob(r: number, detail: number, rng: Rng, amount: number): BufferGeometry {
  return jitter(new IcosahedronGeometry(r, detail), r * amount, rng);
}

export function treeGeometry(species: TreeSpecies, lod: 0 | 1): BufferGeometry {
  const rng = createRng(species.length * 97 + lod * 13 + 7);
  const d = lod === 0 ? 1 : 0;
  const trunkSides = lod === 0 ? 7 : 5;
  const parts: BufferGeometry[] = [];

  switch (species) {
    case 'maple': {
      parts.push(
        part(new CylinderGeometry(0.15, 0.27, 2.4, trunkSides), grad(0x4f3222, 0x7a5236, 0, 2.4), {
          pos: [0, 1.2, 0],
        }),
      );
      if (lod === 0) {
        parts.push(
          part(new CylinderGeometry(0.06, 0.1, 1.2, 5), 0x6b4630, {
            pos: [0.45, 2.2, 0.1],
            rot: [0, 0, -0.8],
          }),
        );
      }
      const col = grad(0xa8321c, 0xf39a3a, 2.0, 4.8, rng);
      const blobs: [number, number, number, number][] = [
        [0, 3.1, 0, 1.55],
        [0.95, 2.75, 0.35, 1.1],
        [-0.85, 2.85, -0.25, 1.15],
        [0.15, 4.0, -0.15, 1.05],
        [-0.2, 3.2, 0.95, 0.95],
      ];
      for (const [x, y, z, r] of lod === 0 ? blobs : blobs.slice(0, 3)) {
        parts.push(part(blob(r, d, rng, 0.28), col, { pos: [x, y, z] }));
      }
      break;
    }
    case 'oak': {
      parts.push(
        part(new CylinderGeometry(0.26, 0.4, 2.0, trunkSides), grad(0x4a3123, 0x6e4a33, 0, 2), {
          pos: [0, 1, 0],
        }),
      );
      const col = grad(0xb8561f, 0xf4bb4a, 1.8, 4.2, rng);
      const blobs: [number, number, number, number][] = [
        [0, 2.9, 0, 1.75],
        [1.35, 2.55, 0.2, 1.2],
        [-1.3, 2.6, -0.2, 1.25],
        [0.2, 2.6, 1.25, 1.15],
        [-0.15, 2.7, -1.25, 1.15],
        [0.1, 3.7, 0.1, 1.15],
      ];
      for (const [x, y, z, r] of lod === 0 ? blobs : [blobs[0]!, blobs[1]!, blobs[2]!]) {
        parts.push(part(blob(r, d, rng, 0.25), col, { pos: [x, y, z], scale: [1, 0.78, 1] }));
      }
      break;
    }
    case 'birch': {
      const bark = new Color(0xeae4d7);
      const mark = new Color(0x3b3530);
      parts.push(
        part(
          new CylinderGeometry(0.1, 0.15, 3.6, trunkSides, lod === 0 ? 6 : 2),
          (x, y, z) => {
            const band = Math.sin(y * 7.3 + Math.atan2(z, x) * 2) > 0.82;
            return band ? mark : bark;
          },
          { pos: [0, 1.8, 0] },
        ),
      );
      const col = grad(0xd9a520, 0xfbe27a, 2.4, 5.6, rng);
      const blobs: [number, number, number, number][] = [
        [0, 3.6, 0, 1.0],
        [0.35, 4.5, 0.15, 0.85],
        [-0.35, 3.1, -0.2, 0.85],
        [0.1, 5.2, -0.1, 0.6],
      ];
      for (const [x, y, z, r] of lod === 0 ? blobs : blobs.slice(0, 2)) {
        parts.push(part(blob(r, d, rng, 0.25), col, { pos: [x, y, z], scale: [1, 1.35, 1] }));
      }
      break;
    }
    case 'pine': {
      parts.push(
        part(new CylinderGeometry(0.14, 0.24, 1.4, trunkSides), 0x5a3b28, { pos: [0, 0.7, 0] }),
      );
      const tiers: [number, number, number][] = [
        [1.4, 1.55, 2.0],
        [2.5, 1.2, 1.8],
        [3.5, 0.85, 1.5],
        [4.3, 0.5, 1.1],
      ];
      const col = grad(0x23452f, 0x56804c, 1.2, 5.2, rng);
      for (const [y, r, h] of lod === 0 ? tiers : tiers.slice(0, 3)) {
        parts.push(
          part(jitter(new ConeGeometry(r, h, lod === 0 ? 8 : 6), r * 0.12, rng), col, {
            pos: [0, y + h / 2 - 0.2, 0],
          }),
        );
      }
      break;
    }
  }
  return mergeParts(parts);
}

/** Per-variant tints multiplied onto tree colours (variant 3 = the glade's golden tree). */
export const TREE_TINTS: readonly Color[] = [
  new Color(1.0, 0.8, 0.78),
  new Color(1.0, 1.0, 1.0),
  new Color(1.04, 1.08, 0.82),
  new Color(1.35, 1.45, 0.75),
];

export function grassGeometry(): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const base = new Color(0x8c8a3c);
  const tip = new Color(0xf0cf6c);
  const blades = 5;
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + b * 0.7;
    const lean = 0.12 + (b % 2) * 0.06;
    const h = 0.38 + (b % 3) * 0.08;
    const w = 0.065;
    const cx = Math.cos(a) * 0.06;
    const cz = Math.sin(a) * 0.06;
    const px = -Math.sin(a) * w;
    const pz = Math.cos(a) * w;
    positions.push(
      cx - px,
      0,
      cz - pz,
      cx + px,
      0,
      cz + pz,
      cx + Math.cos(a) * lean,
      h,
      cz + Math.sin(a) * lean,
    );
    colors.push(base.r, base.g, base.b, base.r, base.g, base.b, tip.r, tip.g, tip.b);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  // Normals point up so grass is lit like the ground under it (no dark back faces).
  g.setAttribute(
    'normal',
    new Float32BufferAttribute(new Array(positions.length / 3).fill([0, 1, 0]).flat(), 3),
  );
  g.computeBoundingSphere();
  return g;
}

/** Small cluster of autumn wildflowers (asters and golden-rod) on short stems. */
export function flowerGeometry(): BufferGeometry {
  const rng = createRng(404);
  const heads = [0xf4f0e6, 0xf5c542, 0x9b7fd1, 0xe8774a];
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = i * 1.9;
    const r = i === 0 ? 0 : 0.13;
    const h = 0.22 + rng() * 0.14;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    parts.push(part(new BoxGeometry(0.02, h, 0.02), 0x5f7a35, { pos: [x, h / 2, z] }));
    parts.push(
      part(new OctahedronGeometry(0.075, 0), heads[i % heads.length]!, {
        pos: [x, h, z],
        scale: [1, 0.45, 1],
      }),
    );
  }
  const g = mergeParts(parts);
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}

export const BUSH_COLORS: readonly [number, number][] = [
  [0x8e2a1c, 0xd9573a],
  [0xb5571d, 0xf09a3a],
  [0x5f6a2a, 0xa2a447],
];

export function bushGeometry(variant: number): BufferGeometry {
  const rng = createRng(variant * 11 + 3);
  const [lo, hi] = BUSH_COLORS[variant % BUSH_COLORS.length]!;
  const col = grad(lo, hi, 0, 1.2, rng);
  return mergeParts([
    part(blob(0.65, 0, rng, 0.3), col, { pos: [0, 0.45, 0], scale: [1.2, 0.85, 1.1] }),
    part(blob(0.5, 0, rng, 0.3), col, { pos: [0.45, 0.4, 0.2] }),
    part(blob(0.45, 0, rng, 0.3), col, { pos: [-0.4, 0.35, -0.15] }),
  ]);
}

export function rockGeometry(variant: number): BufferGeometry {
  const rng = createRng(variant * 31 + 5);
  const g = jitter(new DodecahedronGeometry(0.8, variant === 1 ? 1 : 0), 0.35, rng);
  const col = grad(0x6f675e, 0xb3a796, -0.5, 0.8, rng);
  return mergeParts([part(g, col, { pos: [0, 0.25, 0], scale: [1.15, 0.72, 1] })]);
}

export function standingStoneGeometry(): BufferGeometry {
  const rng = createRng(77);
  const g = jitter(new BoxGeometry(0.7, 2.4, 0.45, 1, 3, 1), 0.16, rng);
  return mergeParts([part(g, (_x, y) => (y > 1.0 ? 0x7c8a55 : 0x8b8478), { pos: [0, 1.1, 0] })]);
}

export function mushroomGeometry(glow = false): BufferGeometry {
  const cap = glow ? 0x8ff0dc : 0xc63c2a;
  const stem = glow ? 0xd8fff4 : 0xf0e3c8;
  const parts = [
    part(new CylinderGeometry(0.04, 0.05, 0.2, 6), stem, { pos: [0, 0.1, 0] }),
    part(new SphereGeometry(0.13, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), cap, {
      pos: [0, 0.18, 0],
    }),
    part(new CylinderGeometry(0.03, 0.04, 0.13, 6), stem, { pos: [0.14, 0.065, 0.05] }),
    part(new SphereGeometry(0.08, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), cap, {
      pos: [0.14, 0.12, 0.05],
    }),
  ];
  return mergeParts(parts);
}

export function pumpkinGeometry(): BufferGeometry {
  const body = new SphereGeometry(0.38, 14, 9);
  const pos = body.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const k = 1 + Math.cos(a * 8) * 0.06;
    pos.setXYZ(i, x * k, pos.getY(i) * 0.72, z * k);
  }
  const orange = new Color(0xe9792a);
  const rib = new Color(0xb9541b);
  const c = new Color();
  return mergeParts([
    part(
      body,
      (x, _y, z) =>
        c
          .copy(rib)
          .lerp(orange, Math.cos(Math.atan2(z, x) * 8) * 0.5 + 0.5)
          .getHex(),
      {
        pos: [0, 0.26, 0],
      },
    ),
    part(new CylinderGeometry(0.035, 0.05, 0.16, 5), 0x5d6a2c, {
      pos: [0, 0.58, 0],
      rot: [0.2, 0, 0.15],
    }),
  ]);
}

/** Golden wheat stalk cluster for the farm rows. */
export function wheatGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    const x = Math.cos(a) * 0.12;
    const z = Math.sin(a) * 0.12;
    const h = 0.7 + (i % 3) * 0.1;
    parts.push(part(new BoxGeometry(0.025, h, 0.025), 0xc9a24a, { pos: [x, h / 2, z] }));
    parts.push(
      part(new OctahedronGeometry(0.06, 0), 0xf0c75e, {
        pos: [x, h + 0.05, z],
        scale: [0.7, 2, 0.7],
      }),
    );
  }
  return mergeParts(parts);
}

export function cabbageGeometry(): BufferGeometry {
  const rng = createRng(12);
  return mergeParts([
    part(blob(0.26, 1, rng, 0.2), grad(0x5b8a3c, 0xa9cc6a, 0, 0.4), {
      pos: [0, 0.2, 0],
      scale: [1, 0.8, 1],
    }),
  ]);
}
