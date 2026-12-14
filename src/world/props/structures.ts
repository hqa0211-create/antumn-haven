import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Matrix4,
  SphereGeometry,
} from 'three';
import { createRng } from '../../core/rng';
import { mergeParts, part } from '../../render/geometry';
import type { DeckDef } from '../layout/valley';

/** Procedural wooden structures. All builders return world-space, vertex-coloured geometry. */

const PLANK = [0xa8743f, 0x93633a, 0xb58149];
const DARK_WOOD = 0x5e3d25;

const place = (g: BufferGeometry, x: number, y: number, z: number, rotY = 0): BufferGeometry =>
  g.applyMatrix4(new Matrix4().makeRotationY(rotY).setPosition(x, y, z));

/** Plank deck with optional railings (bridge) or mooring posts (dock). */
export function buildDeck(deck: DeckDef, kind: 'bridge' | 'dock'): BufferGeometry {
  const rng = createRng(kind === 'bridge' ? 5 : 6);
  const parts: BufferGeometry[] = [];
  const L = deck.length;
  const W = deck.width;
  const y = deck.height;
  const plank = 0.42;
  const n = Math.round(L / plank);
  for (let i = 0; i < n; i++) {
    const z = -L / 2 + plank * (i + 0.5);
    parts.push(
      part(new BoxGeometry(W + (rng() - 0.5) * 0.12, 0.12, plank * 0.9), PLANK[i % 3]!, {
        pos: [(rng() - 0.5) * 0.06, y - 0.06, z],
        rot: [0, (rng() - 0.5) * 0.03, 0],
      }),
    );
  }
  // Stringers under the planks.
  for (const sx of [-1, 1]) {
    parts.push(
      part(new BoxGeometry(0.18, 0.22, L), DARK_WOOD, { pos: [sx * (W / 2 - 0.2), y - 0.23, 0] }),
    );
  }
  // Piles down into the water / riverbed.
  const pileStep = kind === 'bridge' ? 3.4 : 2.6;
  for (let z = -L / 2 + 0.4; z <= L / 2; z += pileStep) {
    for (const sx of [-1, 1]) {
      parts.push(
        part(new CylinderGeometry(0.13, 0.15, y + 2.2, 6), DARK_WOOD, {
          pos: [sx * (W / 2 - 0.15), (y - 2.2) / 2, z],
        }),
      );
    }
  }
  if (kind === 'bridge') {
    const postStep = L / 5;
    for (const sx of [-1, 1]) {
      for (let k = 0; k <= 5; k++) {
        parts.push(
          part(new BoxGeometry(0.16, 1.0, 0.16), DARK_WOOD, {
            pos: [sx * (W / 2 - 0.05), y + 0.45, -L / 2 + k * postStep],
          }),
        );
      }
      parts.push(
        part(new BoxGeometry(0.12, 0.12, L + 0.2), 0x8a5a33, {
          pos: [sx * (W / 2 - 0.05), y + 0.92, 0],
        }),
      );
      parts.push(
        part(new BoxGeometry(0.08, 0.08, L), 0x8a5a33, { pos: [sx * (W / 2 - 0.05), y + 0.5, 0] }),
      );
    }
  } else {
    // Mooring posts at the end of the dock.
    for (const sx of [-1, 1]) {
      parts.push(
        part(new CylinderGeometry(0.14, 0.14, 0.9, 6), DARK_WOOD, {
          pos: [sx * (W / 2 - 0.1), y + 0.35, L / 2 - 0.3],
        }),
      );
    }
  }
  return place(mergeParts(parts), deck.x, 0, deck.z, deck.rotY);
}

export function buildRowboat(x: number, z: number, rotY: number): BufferGeometry {
  const hull = new SphereGeometry(1, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const parts = [
    part(hull, (_x, y) => (y > -0.15 ? 0x8c5a32 : 0x6e4426), {
      scale: [0.75, 0.42, 1.7],
      pos: [0, 0.32, 0],
    }),
    part(new BoxGeometry(1.3, 0.04, 3.0), 0x4f3420, { pos: [0, 0.22, 0] }),
    part(new BoxGeometry(1.35, 0.08, 0.32), 0xa8743f, { pos: [0, 0.36, -0.5] }),
    part(new BoxGeometry(1.35, 0.08, 0.32), 0xa8743f, { pos: [0, 0.36, 0.6] }),
    part(new BoxGeometry(0.08, 0.06, 2.2), 0xb58149, {
      pos: [0.35, 0.42, 0.2],
      rot: [0, 0.15, 0.2],
    }),
  ];
  return place(mergeParts(parts), x, 0, z, rotY);
}

/** Fence posts + two rails between consecutive points; `skip(t)` leaves gaps (gates). */
export function buildFence(
  points: readonly { x: number; z: number; y: number }[],
  postStep = 2,
): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const rot = Math.atan2(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.round(len / postStep));
    for (let k = 0; k <= n; k++) {
      if (k === n && i < points.length - 2) continue;
      const t = k / n;
      parts.push(
        part(new BoxGeometry(0.16, 1.05, 0.16), DARK_WOOD, {
          pos: [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + 0.45, a.z + (b.z - a.z) * t],
        }),
      );
    }
    const mx = (a.x + b.x) / 2;
    const mz = (a.z + b.z) / 2;
    const my = (a.y + b.y) / 2;
    for (const h of [0.42, 0.78]) {
      parts.push(
        part(new BoxGeometry(0.07, 0.11, len), 0xa8743f, {
          pos: [mx, my + h, mz],
          rot: [0, rot, 0],
        }),
      );
    }
  }
  return mergeParts(parts);
}

export function buildWell(
  x: number,
  y: number,
  z: number,
): { solid: BufferGeometry; dark: BufferGeometry } {
  const solid = mergeParts([
    part(new CylinderGeometry(1.0, 1.08, 0.9, 12, 1, true), 0x8f8578, { pos: [0, 0.45, 0] }),
    part(new CylinderGeometry(1.12, 1.12, 0.14, 12), 0x7d7368, { pos: [0, 0.92, 0] }),
    part(new BoxGeometry(0.16, 2.1, 0.16), DARK_WOOD, { pos: [-0.95, 1.05, 0] }),
    part(new BoxGeometry(0.16, 2.1, 0.16), DARK_WOOD, { pos: [0.95, 1.05, 0] }),
    part(new BoxGeometry(2.2, 0.1, 0.1), 0x8a5a33, { pos: [0, 1.75, 0] }),
    part(new BoxGeometry(2.4, 0.1, 1.3), 0x8e3520, { pos: [0, 2.2, 0.42], rot: [0.62, 0, 0] }),
    part(new BoxGeometry(2.4, 0.1, 1.3), 0xb84a2c, { pos: [0, 2.2, -0.42], rot: [-0.62, 0, 0] }),
    part(new CylinderGeometry(0.16, 0.13, 0.25, 8), 0x9a6a3c, { pos: [0.2, 1.35, 0] }),
  ]);
  const dark = mergeParts([
    part(new CylinderGeometry(0.95, 0.95, 0.05, 12), 0x223a44, { pos: [0, 0.55, 0] }),
  ]);
  return { solid: place(solid, x, y, z), dark: place(dark, x, y, z) };
}

/** A wooden rain barrel with iron hoops, full to the brim. */
export function buildRainBarrel(x: number, y: number, z: number): BufferGeometry {
  return place(
    mergeParts([
      part(new CylinderGeometry(0.42, 0.36, 0.95, 12), 0x9a6a3c, { pos: [0, 0.48, 0] }),
      part(new CylinderGeometry(0.44, 0.44, 0.07, 12), 0x4a4440, { pos: [0, 0.2, 0] }),
      part(new CylinderGeometry(0.45, 0.45, 0.07, 12), 0x4a4440, { pos: [0, 0.78, 0] }),
      part(new CylinderGeometry(0.38, 0.38, 0.03, 12), 0x3f6f86, { pos: [0, 0.92, 0] }),
      part(new BoxGeometry(0.22, 0.05, 0.12), DARK_WOOD, { pos: [0.4, 0.3, 0] }),
      part(new BoxGeometry(0.9, 0.08, 0.9), 0x7a5236, { pos: [0, 0.03, 0] }),
    ]),
    x,
    y,
    z,
  );
}

/**
 * A river fishing spot: a little plank landing on the bank and a post with a fish sign. Local +z
 * faces the water.
 */
export function buildFishingLanding(x: number, y: number, z: number, rotY: number): BufferGeometry {
  const parts = [];
  for (let i = 0; i < 4; i++)
    parts.push(
      part(new BoxGeometry(1.7, 0.07, 0.36), i % 2 ? 0x9a6a3c : 0x8a5c33, {
        pos: [0, 0.06, -0.55 + i * 0.38],
      }),
    );
  parts.push(
    part(new BoxGeometry(0.12, 0.2, 1.55), DARK_WOOD, { pos: [-0.7, 0.02, 0] }),
    part(new BoxGeometry(0.12, 0.2, 1.55), DARK_WOOD, { pos: [0.7, 0.02, 0] }),
    part(new BoxGeometry(0.1, 1.3, 0.1), DARK_WOOD, { pos: [-0.95, 0.65, -0.7] }),
    // The sign: a little wooden fish.
    part(new SphereGeometry(0.22, 8, 6), 0x6f9fb8, {
      pos: [-0.95, 1.2, -0.62],
      scale: [1.5, 0.75, 0.25],
    }),
    part(new ConeGeometry(0.14, 0.2, 4), 0x5b8aa3, {
      pos: [-0.56, 1.2, -0.62],
      rot: [0, 0, -Math.PI / 2],
      scale: [1, 1, 0.25],
    }),
    part(new SphereGeometry(0.03, 5, 4), 0x1d1a18, { pos: [-1.2, 1.24, -0.58] }),
  );
  return place(mergeParts(parts), x, y, z, rotY);
}

export function buildLantern(
  x: number,
  y: number,
  z: number,
): { solid: BufferGeometry; glow: BufferGeometry } {
  const solid = mergeParts([
    part(new BoxGeometry(0.12, 1.9, 0.12), 0x3b2a1e, { pos: [0, 0.95, 0] }),
    part(new BoxGeometry(0.5, 0.06, 0.06), 0x3b2a1e, { pos: [0.18, 1.85, 0] }),
    part(new ConeGeometry(0.2, 0.16, 4), 0x2e2219, {
      pos: [0.38, 1.82, 0],
      rot: [0, Math.PI / 4, 0],
    }),
    part(new BoxGeometry(0.06, 0.06, 0.06), 0x2e2219, { pos: [0.38, 1.48, 0] }),
  ]);
  const glow = mergeParts([
    part(new BoxGeometry(0.2, 0.26, 0.2), 0xffcf73, { pos: [0.38, 1.62, 0] }),
  ]);
  return { solid: place(solid, x, y, z), glow: place(glow, x, y, z) };
}

export function buildSignpost(x: number, y: number, z: number): BufferGeometry {
  return place(
    mergeParts([
      part(new BoxGeometry(0.14, 1.8, 0.14), DARK_WOOD, { pos: [0, 0.9, 0] }),
      part(new BoxGeometry(1.1, 0.28, 0.06), 0xb58149, { pos: [0.3, 1.5, 0], rot: [0, 0.4, 0] }),
      part(new BoxGeometry(1.0, 0.26, 0.06), 0xa8743f, {
        pos: [-0.25, 1.15, 0],
        rot: [0, -0.5, 0],
      }),
    ]),
    x,
    y,
    z,
  );
}

export function buildHayBale(x: number, y: number, z: number, rot: number): BufferGeometry {
  return place(
    mergeParts([
      part(
        new CylinderGeometry(0.6, 0.6, 1.1, 12),
        (px, py, pz) => {
          const r = Math.hypot(px, pz);
          return r < 0.5 && Math.abs(py) > 0.5
            ? 0xc79f4a
            : Math.abs(py) % 0.36 < 0.05
              ? 0xb88d3c
              : 0xdcb860;
        },
        { pos: [0, 0.6, 0], rot: [0, 0, Math.PI / 2] },
      ),
    ]),
    x,
    y,
    z,
    rot,
  );
}

export function buildScarecrow(x: number, y: number, z: number): BufferGeometry {
  return place(
    mergeParts([
      part(new BoxGeometry(0.12, 2.0, 0.12), DARK_WOOD, { pos: [0, 1.0, 0] }),
      part(new BoxGeometry(1.5, 0.1, 0.1), DARK_WOOD, { pos: [0, 1.45, 0] }),
      part(new BoxGeometry(0.7, 0.75, 0.35), 0x5d7a9a, { pos: [0, 1.3, 0] }),
      part(new BoxGeometry(1.2, 0.2, 0.25), 0x8a3a2a, { pos: [0, 1.5, 0] }),
      part(new SphereGeometry(0.3, 10, 7), 0xe9792a, { pos: [0, 1.95, 0], scale: [1, 0.85, 1] }),
      part(new CylinderGeometry(0.45, 0.45, 0.04, 10), 0xc9a45a, { pos: [0, 2.18, 0] }),
      part(new ConeGeometry(0.24, 0.35, 8), 0xc9a45a, { pos: [0, 2.36, 0] }),
      part(new BoxGeometry(0.2, 0.08, 0.06), 0xf0c75e, { pos: [0.72, 1.42, 0], rot: [0, 0, 0.4] }),
      part(new BoxGeometry(0.2, 0.08, 0.06), 0xf0c75e, {
        pos: [-0.72, 1.42, 0],
        rot: [0, 0, -0.4],
      }),
    ]),
    x,
    y,
    z,
    0.3,
  );
}

/** A survey stake with a ribbon, marking a corner of a building plot. */
export function buildPlotStake(x: number, y: number, z: number, rotY: number): BufferGeometry {
  return place(
    mergeParts([
      part(new BoxGeometry(0.08, 0.95, 0.08), 0xc9a06a, { pos: [0, 0.45, 0] }),
      part(new ConeGeometry(0.06, 0.12, 4), 0xc9a06a, { pos: [0, -0.02, 0], rot: [Math.PI, 0, 0] }),
      part(new BoxGeometry(0.1, 0.08, 0.1), 0xe8742a, { pos: [0, 0.82, 0] }),
      part(new BoxGeometry(0.3, 0.12, 0.012), 0xe8742a, {
        pos: [0.17, 0.76, 0],
        rot: [0, 0, -0.35],
      }),
    ]),
    x,
    y,
    z,
    rotY,
  );
}

/** A little sign by a building plot: a board with a painted house. */
export function buildPlotSign(x: number, y: number, z: number, rotY: number): BufferGeometry {
  return place(
    mergeParts([
      part(new BoxGeometry(0.1, 1.1, 0.1), DARK_WOOD, { pos: [-0.35, 0.55, 0] }),
      part(new BoxGeometry(0.1, 1.1, 0.1), DARK_WOOD, { pos: [0.35, 0.55, 0] }),
      part(new BoxGeometry(1.0, 0.55, 0.06), 0xb58149, { pos: [0, 0.9, 0.05] }),
      part(new BoxGeometry(0.36, 0.2, 0.02), 0xf1e4c8, { pos: [0, 0.82, 0.09] }),
      part(new ConeGeometry(0.28, 0.16, 4), 0xb84a2c, {
        pos: [0, 1.0, 0.09],
        rot: [0, Math.PI / 4, 0],
        scale: [1, 1, 0.12],
      }),
    ]),
    x,
    y,
    z,
    rotY,
  );
}
