import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  SphereGeometry,
} from 'three';
import type { AnimalKind } from '../../data/animals';
import { mergeParts, part } from '../../render/geometry';

/**
 * Procedural low-poly farm animals. Each animal is a few separately animated parts, every part
 * modelled around its own pivot so the view can swing legs, nod heads and swish tails:
 *  - body: local to the animal (origin on the ground, facing +z)
 *  - head: around the neck pivot
 *  - leg: one leg hanging down from its hip pivot (used for every leg)
 *  - tail / fleece: optional extras (the sheep's fleece grows back after shearing)
 * Ducks float: their origin is at the waterline.
 */

type V3 = readonly [number, number, number];

export interface AnimalModel {
  readonly body: BufferGeometry;
  readonly head: BufferGeometry;
  readonly headPivot: V3;
  readonly leg: BufferGeometry | null;
  readonly legPivots: readonly V3[];
  readonly tail: BufferGeometry | null;
  readonly tailPivot: V3;
  readonly fleece: BufferGeometry | null;
  /** Height of the floating "ready" marker above the origin. */
  readonly markerY: number;
}

const sphere = (r: number, w = 8, h = 6) => new SphereGeometry(r, w, h);
const ico = (r: number) => new IcosahedronGeometry(r, 0);

function chicken(): AnimalModel {
  const white = 0xf6f1e6;
  const body = mergeParts([
    part(sphere(0.17, 9, 7), white, { pos: [0, 0.27, 0], scale: [1, 0.88, 1.22] }),
    // Tail feathers, swept up at the back.
    part(new ConeGeometry(0.1, 0.22, 5), 0xece4d4, { pos: [0, 0.38, -0.19], rot: [-0.9, 0, 0] }),
    // Wings folded at the sides.
    ...[-1, 1].map((s) =>
      part(sphere(0.1, 6, 5), 0xe8e0d0, { pos: [s * 0.15, 0.28, -0.02], scale: [0.35, 0.75, 1.2] }),
    ),
  ]);
  const head = mergeParts([
    part(sphere(0.085, 8, 6), white, { pos: [0, 0.07, 0.03] }),
    part(new ConeGeometry(0.03, 0.08, 4), 0xf0a020, {
      pos: [0, 0.06, 0.13],
      rot: [Math.PI / 2, 0, 0],
    }),
    // Comb and wattle.
    ...[-0.03, 0, 0.03].map((dz, i) =>
      part(new BoxGeometry(0.025, 0.05 + (i === 1 ? 0.02 : 0), 0.035), 0xd8322a, {
        pos: [0, 0.16, 0.03 + dz],
      }),
    ),
    part(sphere(0.022, 5, 4), 0xd8322a, { pos: [0, 0.01, 0.1], scale: [0.8, 1.3, 0.8] }),
    ...[-1, 1].map((s) => part(sphere(0.014, 5, 4), 0x1d1a18, { pos: [s * 0.068, 0.09, 0.07] })),
  ]);
  const leg = mergeParts([
    part(new CylinderGeometry(0.014, 0.012, 0.16, 5), 0xe79a2a, { pos: [0, -0.08, 0] }),
    part(new BoxGeometry(0.06, 0.012, 0.07), 0xe79a2a, { pos: [0, -0.158, 0.02] }),
  ]);
  return {
    body,
    head,
    headPivot: [0, 0.36, 0.15],
    leg,
    legPivots: [
      [-0.06, 0.16, 0],
      [0.06, 0.16, 0],
    ],
    tail: null,
    tailPivot: [0, 0, 0],
    fleece: null,
    markerY: 0.8,
  };
}

function cow(): AnimalModel {
  const white = 0xf3efe6;
  const patch = 0x2b2622;
  const body = mergeParts([
    part(new BoxGeometry(0.86, 0.72, 1.5), white, { pos: [0, 0.98, 0] }),
    part(new BoxGeometry(0.7, 0.2, 1.3), white, { pos: [0, 1.38, 0] }),
    // Patches on the flanks and back.
    part(new BoxGeometry(0.88, 0.42, 0.5), patch, { pos: [0, 1.06, -0.28] }),
    part(new BoxGeometry(0.88, 0.3, 0.36), patch, { pos: [0, 0.92, 0.42] }),
    part(new BoxGeometry(0.5, 0.21, 0.4), patch, { pos: [0.12, 1.39, 0.1] }),
    // Udder.
    part(new BoxGeometry(0.34, 0.16, 0.34), 0xf1a7a2, { pos: [0, 0.6, -0.36] }),
  ]);
  const head = mergeParts([
    part(new BoxGeometry(0.44, 0.42, 0.46), white, { pos: [0, -0.04, 0.24] }),
    part(new BoxGeometry(0.46, 0.18, 0.47), patch, { pos: [0, 0.13, 0.24] }),
    part(new BoxGeometry(0.4, 0.22, 0.16), 0xf0aeaa, { pos: [0, -0.15, 0.5] }),
    ...[-1, 1].flatMap((s) => [
      part(sphere(0.025, 5, 4), 0x1d1a18, { pos: [s * 0.08, -0.15, 0.585] }),
      part(new ConeGeometry(0.05, 0.16, 5), 0xeee2c4, {
        pos: [s * 0.17, 0.25, 0.18],
        rot: [0, 0, -s * 0.5],
      }),
      part(new BoxGeometry(0.18, 0.08, 0.1), 0x6b4a36, {
        pos: [s * 0.29, 0.12, 0.14],
        rot: [0, 0, s * 0.3],
      }),
      part(sphere(0.035, 6, 5), 0x1d1a18, { pos: [s * 0.2, 0.04, 0.4] }),
    ]),
  ]);
  const leg = mergeParts([
    part(new BoxGeometry(0.17, 0.58, 0.17), white, { pos: [0, -0.29, 0] }),
    part(new BoxGeometry(0.19, 0.1, 0.19), 0x3a2a20, { pos: [0, -0.58, 0] }),
  ]);
  const tail = mergeParts([
    part(new BoxGeometry(0.05, 0.6, 0.05), white, { pos: [0, -0.3, 0] }),
    part(new BoxGeometry(0.1, 0.14, 0.1), patch, { pos: [0, -0.62, 0] }),
  ]);
  return {
    body,
    head,
    headPivot: [0, 1.22, 0.72],
    leg,
    legPivots: [
      [-0.27, 0.64, 0.56],
      [0.27, 0.64, -0.56],
      [0.27, 0.64, 0.56],
      [-0.27, 0.64, -0.56],
    ],
    tail,
    tailPivot: [0, 1.32, -0.76],
    fleece: null,
    markerY: 2.2,
  };
}

function sheep(): AnimalModel {
  const cream = 0xf1e8d6;
  const body = mergeParts([
    // The sheared body under the fleece.
    part(sphere(0.3, 8, 6), 0xe2d6bf, { pos: [0, 0.62, 0], scale: [0.95, 0.85, 1.25] }),
  ]);
  const puffs: [number, number, number, number][] = [
    [0, 0.68, 0, 0.36],
    [0, 0.78, 0.26, 0.24],
    [0, 0.78, -0.26, 0.24],
    [0.2, 0.66, 0.15, 0.22],
    [-0.2, 0.66, 0.15, 0.22],
    [0.2, 0.66, -0.17, 0.22],
    [-0.2, 0.66, -0.17, 0.22],
    [0, 0.94, 0, 0.22],
  ];
  const fleece = mergeParts(puffs.map(([x, y, z, r]) => part(ico(r), cream, { pos: [x, y, z] })));
  const face = 0x3b2c25;
  const head = mergeParts([
    part(new BoxGeometry(0.2, 0.24, 0.26), face, { pos: [0, -0.02, 0.1] }),
    part(ico(0.13), cream, { pos: [0, 0.12, 0.04] }),
    ...[-1, 1].flatMap((s) => [
      part(new BoxGeometry(0.14, 0.05, 0.07), face, {
        pos: [s * 0.15, 0.02, 0.05],
        rot: [0, 0, s * 0.35],
      }),
      part(sphere(0.022, 5, 4), 0xf6f1e6, { pos: [s * 0.07, 0.03, 0.22] }),
    ]),
  ]);
  const leg = part(new BoxGeometry(0.08, 0.4, 0.08), face, { pos: [0, -0.2, 0] });
  return {
    body,
    head,
    headPivot: [0, 0.75, 0.42],
    leg,
    legPivots: [
      [-0.15, 0.4, 0.22],
      [0.15, 0.4, -0.22],
      [0.15, 0.4, 0.22],
      [-0.15, 0.4, -0.22],
    ],
    tail: null,
    tailPivot: [0, 0, 0],
    fleece,
    markerY: 1.55,
  };
}

function duck(): AnimalModel {
  const body = mergeParts([
    part(sphere(0.16, 9, 7), 0xf3eee4, { pos: [0, 0.07, 0], scale: [1, 0.72, 1.38] }),
    part(new ConeGeometry(0.07, 0.14, 5), 0xe8e1d4, { pos: [0, 0.14, -0.22], rot: [-1.1, 0, 0] }),
    ...[-1, 1].map((s) =>
      part(sphere(0.09, 6, 5), 0xd9cfbd, { pos: [s * 0.12, 0.1, -0.02], scale: [0.4, 0.6, 1.25] }),
    ),
  ]);
  const head = mergeParts([
    part(new CylinderGeometry(0.05, 0.06, 0.12, 6), 0xf3eee4, { pos: [0, 0.03, 0] }),
    part(sphere(0.075, 8, 6), 0x2f7a4a, { pos: [0, 0.12, 0.02] }),
    part(new BoxGeometry(0.07, 0.025, 0.1), 0xf0a020, { pos: [0, 0.1, 0.12] }),
    ...[-1, 1].map((s) => part(sphere(0.013, 5, 4), 0x1d1a18, { pos: [s * 0.055, 0.14, 0.06] })),
  ]);
  return {
    body,
    head,
    headPivot: [0, 0.14, 0.16],
    leg: null,
    legPivots: [],
    tail: null,
    tailPivot: [0, 0, 0],
    fleece: null,
    markerY: 0.7,
  };
}

export function animalModel(kind: AnimalKind): AnimalModel {
  switch (kind) {
    case 'chicken':
      return chicken();
    case 'cow':
      return cow();
    case 'sheep':
      return sheep();
    case 'duck':
      return duck();
  }
}

/** A laid egg: chicken eggs are brown, duck eggs pale blue (colours via instance colour). */
export function eggGeometry(): BufferGeometry {
  return mergeParts([
    part(sphere(0.06, 8, 6), 0xffffff, { pos: [0, 0.06, 0], scale: [1, 1.3, 1] }),
  ]);
}

/** The little floating marker over an animal with something ready (a golden drop). */
export function readyMarkerGeometry(): BufferGeometry {
  return mergeParts([
    part(sphere(0.12, 10, 8), 0xffd45a, { pos: [0, 0, 0] }),
    part(new ConeGeometry(0.085, 0.16, 8), 0xffd45a, { pos: [0, 0.13, 0] }),
  ]);
}

/** Height of the ready marker above each kind's origin (no geometry built). */
export const MARKER_Y: Readonly<Record<AnimalKind, number>> = {
  chicken: 0.8,
  cow: 2.2,
  sheep: 1.55,
  duck: 0.7,
};
