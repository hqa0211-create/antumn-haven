import {
  type BufferGeometry,
  BoxGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  TetrahedronGeometry,
} from 'three';
import { createRng } from '../../core/rng';
import { mergeParts, part } from '../../render/geometry';
import type { TreeSpecies } from '../../world/scatter';

/** Procedural placeholder models for gathering (replaceable by asset-pack models later). */

/** Trunk base radius per species (matches `treeGeometry`), for sizing stumps. */
export const TRUNK_RADIUS: Readonly<Record<TreeSpecies, number>> = {
  maple: 0.27,
  oak: 0.4,
  birch: 0.15,
  pine: 0.24,
};

/** Unit stump: radius 1, about 0.36 tall; scaled per tree. */
export function stumpGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  // Bark sides with a pale, ringed cut face on top.
  parts.push(
    part(
      new CylinderGeometry(0.96, 1.08, 0.36, 9),
      (x, y, z) => {
        if (y < 0.17) return 0x5a3b28;
        const r = Math.hypot(x, z);
        if (r > 0.86) return 0x6e4a33;
        return Math.sin(r * 22) > 0.55 ? 0xc99a62 : 0xe6c08a;
      },
      { pos: [0, 0.16, 0] },
    ),
  );
  // A splinter sticking up where the trunk broke.
  parts.push(
    part(new TetrahedronGeometry(0.32), 0xd9ac72, {
      pos: [0.35, 0.44, 0.1],
      scale: [0.7, 1.1, 0.5],
      rot: [0.2, 0.4, 0.1],
    }),
  );
  // Roots.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    parts.push(
      part(new BoxGeometry(0.75, 0.16, 0.28), 0x4f3222, {
        pos: [Math.cos(a) * 0.95, 0.04, Math.sin(a) * 0.95],
        rot: [0, -a, 0.25],
      }),
    );
  }
  return mergeParts(parts);
}

/** Berry cluster that sits on a bush (matches `bushGeometry`'s shape). */
export function berryClusterGeometry(): BufferGeometry {
  const rng = createRng(4242);
  const parts: BufferGeometry[] = [];
  const colors = [0xc4243a, 0xd8344a, 0x6a2a72];
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2;
    const up = 0.15 + rng() * 0.85; // upper part of the bush
    const cy = Math.sqrt(1 - up * up);
    const x = Math.cos(a) * cy * 0.82;
    const z = Math.sin(a) * cy * 0.76;
    const y = 0.45 + up * 0.58;
    for (let k = 0; k < 2; k++) {
      parts.push(
        part(new IcosahedronGeometry(0.055 + rng() * 0.02, 0), colors[(i + k) % 3]!, {
          pos: [x + (rng() - 0.5) * 0.09, y + (rng() - 0.5) * 0.07, z + (rng() - 0.5) * 0.09],
        }),
      );
    }
  }
  return mergeParts(parts);
}

/** A fallen branch lying on the ground, with a couple of twigs and dry leaves. */
export function branchGeometry(): BufferGeometry {
  const bark = 0x6b4630;
  return mergeParts([
    part(new CylinderGeometry(0.035, 0.055, 1.15, 5), bark, {
      pos: [0, 0.05, 0],
      rot: [0, 0, Math.PI / 2 - 0.06],
    }),
    part(new CylinderGeometry(0.02, 0.03, 0.42, 4), bark, {
      pos: [0.18, 0.06, 0.14],
      rot: [Math.PI / 2, 0, -0.9],
    }),
    part(new CylinderGeometry(0.018, 0.026, 0.32, 4), bark, {
      pos: [-0.26, 0.06, -0.1],
      rot: [Math.PI / 2, 0, 2.3],
    }),
    part(new BoxGeometry(0.13, 0.012, 0.09), 0xe0612b, {
      pos: [0.33, 0.07, 0.26],
      rot: [0, 0.6, 0.1],
    }),
    part(new BoxGeometry(0.12, 0.012, 0.08), 0xf4c34a, {
      pos: [-0.4, 0.06, -0.2],
      rot: [0, -0.3, 0],
    }),
  ]);
}
