import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Matrix4,
  Shape,
  SphereGeometry,
} from 'three';
import { mergeParts, part } from '../../render/geometry';
import type { HouseDef } from '../layout/valley';

/**
 * Procedural cosy houses. The player's cottage (variant 0) is a log cabin with a porch, chimney
 * and flower boxes; village houses (variants 1–3) are half-timbered plaster cottages.
 * Returns geometry in world space: `solid` (lit, vertex-coloured) and `glow` (unlit windows).
 */

interface HouseStyle {
  wall: number;
  wallAlt: number;
  beam: number;
  roof: number;
  roofDark: number;
  door: number;
  log: boolean;
  wallHeight: number;
}

const STYLES: readonly HouseStyle[] = [
  {
    wall: 0xb07a45,
    wallAlt: 0x9a6538,
    beam: 0x5e3b22,
    roof: 0xb84a2c,
    roofDark: 0x8e3520,
    door: 0x6a3f22,
    log: true,
    wallHeight: 2.7,
  },
  {
    wall: 0xf0e2c6,
    wallAlt: 0xe6d4b2,
    beam: 0x5b3a24,
    roof: 0x7d4a2e,
    roofDark: 0x5f3620,
    door: 0x4f6b4a,
    log: false,
    wallHeight: 2.35,
  },
  {
    wall: 0xeedac0,
    wallAlt: 0xe0c9a8,
    beam: 0x5b3a24,
    roof: 0x9a3f2c,
    roofDark: 0x77301f,
    door: 0x3f5f7a,
    log: false,
    wallHeight: 2.35,
  },
  {
    wall: 0xf3e6cf,
    wallAlt: 0xe5d5b6,
    beam: 0x4d3322,
    roof: 0x6b6a3a,
    roofDark: 0x4f4f2a,
    door: 0x7a3b2a,
    log: false,
    wallHeight: 2.35,
  },
  // 4: the player-built wooden house: honey logs, mossy roof, stone chimney.
  {
    wall: 0xc08a50,
    wallAlt: 0xa87442,
    beam: 0x5e3b22,
    roof: 0x6f7d3c,
    roofDark: 0x56622e,
    door: 0x7a3b2a,
    log: true,
    wallHeight: 2.45,
  },
];

function gable(width: number, height: number, thickness: number): BufferGeometry {
  const s = new Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(0, height);
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false });
  g.translate(0, 0, -thickness / 2);
  return g;
}

export interface HouseGeometry {
  solid: BufferGeometry;
  glow: BufferGeometry;
  /** World position of the chimney top (cottage only). */
  chimney: [number, number, number] | null;
}

export function buildHouse(def: HouseDef, groundY: number): HouseGeometry {
  const st = STYLES[def.variant % STYLES.length]!;
  const W = def.width;
  const D = def.depth;
  const H = st.wallHeight;
  const base = 0.45;
  const top = base + H;
  const pitch = 0.62;
  const roofRise = (D / 2 + 0.55) * Math.tan(pitch);
  const solid: BufferGeometry[] = [];
  const glow: BufferGeometry[] = [];

  // Stone foundation.
  solid.push(part(new BoxGeometry(W + 0.4, base, D + 0.4), 0x8b8175, { pos: [0, base / 2, 0] }));

  // Walls.
  if (st.log) {
    const rows = 7;
    const rh = H / rows;
    for (let r = 0; r < rows; r++) {
      solid.push(
        part(new BoxGeometry(W, rh * 0.94, D), r % 2 ? st.wall : st.wallAlt, {
          pos: [0, base + rh * (r + 0.5), 0],
        }),
      );
    }
  } else {
    solid.push(part(new BoxGeometry(W, H, D), st.wall, { pos: [0, base + H / 2, 0] }));
    // Half-timbering: belt beams and braces.
    for (const y of [base + 0.08, base + H * 0.5, top - 0.08]) {
      solid.push(part(new BoxGeometry(W + 0.06, 0.16, D + 0.06), st.beam, { pos: [0, y, 0] }));
    }
    for (const sx of [-1, 1]) {
      solid.push(
        part(new BoxGeometry(0.14, H * 0.55, 0.08), st.beam, {
          pos: [sx * W * 0.32, base + H * 0.25, D / 2 + 0.03],
          rot: [0, 0, sx * 0.6],
        }),
      );
    }
  }
  // Corner posts.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      solid.push(
        part(new BoxGeometry(0.26, H + 0.1, 0.26), st.beam, {
          pos: [(sx * W) / 2, base + H / 2, (sz * D) / 2],
        }),
      );
    }
  }

  // Gable roof (ridge along local x).
  const slopeLen = (D / 2 + 0.6) / Math.cos(pitch);
  for (const sz of [-1, 1]) {
    const rows = 5;
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows;
      const along = (t - 0.5) * slopeLen;
      const cy = top + roofRise / 2 - Math.sin(pitch) * along;
      const cz = sz * (D / 4 + 0.3 + Math.cos(pitch) * along);
      solid.push(
        part(
          new BoxGeometry(W + 1.0, 0.16, slopeLen / rows + 0.04),
          r % 2 ? st.roof : st.roofDark,
          {
            pos: [0, cy + 0.02 * r, cz],
            rot: [sz * pitch, 0, 0],
          },
        ),
      );
    }
  }
  solid.push(
    part(new BoxGeometry(W + 1.1, 0.18, 0.28), st.roofDark, { pos: [0, top + roofRise + 0.05, 0] }),
  );
  for (const sx of [-1, 1]) {
    solid.push(
      part(gable(D, roofRise, 0.18), st.log ? st.wallAlt : st.wall, {
        pos: [sx * (W / 2 - 0.05), top, 0],
        rot: [0, Math.PI / 2, 0],
      }),
    );
  }

  // Door + frame + knob.
  const doorZ = D / 2 + 0.05;
  solid.push(
    part(new BoxGeometry(1.35, 2.15, 0.08), st.beam, { pos: [0, base + 1.05, doorZ - 0.01] }),
  );
  solid.push(
    part(new BoxGeometry(1.1, 1.95, 0.1), st.door, { pos: [0, base + 0.97, doorZ + 0.01] }),
  );
  solid.push(
    part(new SphereGeometry(0.05, 6, 4), 0xe2b85a, { pos: [0.38, base + 1.0, doorZ + 0.08] }),
  );

  // Windows (front + sides) with frames and flower boxes.
  const windows: [number, number, number, number][] = [
    [-W / 2 + Math.min(1.3, W * 0.22), base + 1.45, D / 2 + 0.04, 0],
    [W / 2 - Math.min(1.3, W * 0.22), base + 1.45, D / 2 + 0.04, 0],
    [W / 2 + 0.04, base + 1.45, 0, Math.PI / 2],
    [-W / 2 - 0.04, base + 1.45, 0, -Math.PI / 2],
  ];
  const flowerColors = [0xe0562f, 0xf2b43a, 0xc2405c];
  windows.forEach(([x, y, z, ry], i) => {
    solid.push(
      part(new BoxGeometry(1.0, 0.95, 0.08), st.beam, { pos: [x, y, z], rot: [0, ry, 0] }),
    );
    glow.push(
      part(new BoxGeometry(0.78, 0.74, 0.1), 0xf7c66d, { pos: [x, y, z], rot: [0, ry, 0] }),
    );
    solid.push(
      part(new BoxGeometry(0.06, 0.74, 0.12), st.beam, { pos: [x, y, z], rot: [0, ry, 0] }),
    );
    if (i < 2) {
      solid.push(
        part(new BoxGeometry(1.0, 0.22, 0.26), 0x7a4a2a, { pos: [x, y - 0.62, z + 0.14] }),
      );
      for (let f = 0; f < 4; f++) {
        solid.push(
          part(new SphereGeometry(0.1, 5, 4), flowerColors[(f + i) % 3]!, {
            pos: [x - 0.36 + f * 0.24, y - 0.44, z + 0.14],
          }),
        );
      }
    }
  });

  let chimney: [number, number, number] | null = null;
  if (def.variant === 0 || def.variant === 4) {
    // Chimney.
    const cx = W / 2 - (def.variant === 0 ? 1.3 : 1.0);
    const cz = -D / 4;
    solid.push(
      part(new BoxGeometry(0.75, 2.6, 0.75), 0x8a7f73, { pos: [cx, top + roofRise - 0.2, cz] }),
    );
    solid.push(
      part(new BoxGeometry(0.9, 0.2, 0.9), 0x6e655b, { pos: [cx, top + roofRise + 1.15, cz] }),
    );
    chimney = [cx, top + roofRise + 1.3, cz];
  }
  if (def.variant === 0) {
    // Porch: deck, posts, little roof, steps, door lantern.
    const pz = D / 2 + 1.1;
    solid.push(part(new BoxGeometry(W * 0.78, 0.22, 2.2), 0x9b6a3e, { pos: [0, 0.32, pz] }));
    for (let k = 0; k < 7; k++) {
      solid.push(
        part(new BoxGeometry(W * 0.78, 0.02, 0.02), 0x6e4a2c, {
          pos: [0, 0.44, pz - 1.0 + k * 0.33],
        }),
      );
    }
    solid.push(part(new BoxGeometry(1.6, 0.16, 0.5), 0x8b5e36, { pos: [0, 0.12, pz + 1.3] }));
    for (const sx of [-1, 1]) {
      solid.push(
        part(new BoxGeometry(0.2, 2.5, 0.2), st.beam, { pos: [sx * 2.6, 1.45, D / 2 + 1.9] }),
      );
    }
    solid.push(
      part(new BoxGeometry(W * 0.86, 0.14, 2.7), st.roofDark, {
        pos: [0, 2.78, D / 2 + 1.15],
        rot: [0.22, 0, 0],
      }),
    );
    solid.push(
      part(new BoxGeometry(0.18, 0.3, 0.18), 0x3b2a1e, { pos: [-0.95, base + 1.75, doorZ + 0.12] }),
    );
    glow.push(
      part(new BoxGeometry(0.13, 0.2, 0.13), 0xffd27a, { pos: [-0.95, base + 1.72, doorZ + 0.12] }),
    );

    // Firewood stack against the east wall.
    for (let r = 0; r < 3; r++) {
      for (let k = 0; k < 4 - r; k++) {
        solid.push(
          part(new CylinderGeometry(0.15, 0.15, 1.3, 6), k % 2 ? 0x8a5a33 : 0x9f6a3c, {
            pos: [W / 2 + 0.45, 0.16 + r * 0.27, -1.2 + k * 0.32 + r * 0.16],
            rot: [0, 0, Math.PI / 2],
          }),
        );
      }
    }
    // Bench beside the door.
    solid.push(part(new BoxGeometry(1.4, 0.08, 0.4), 0x8b5e36, { pos: [1.9, 0.9, D / 2 + 0.45] }));
    for (const sx of [-1, 1])
      solid.push(
        part(new BoxGeometry(0.08, 0.45, 0.35), 0x6e4a2c, {
          pos: [1.9 + sx * 0.6, 0.66, D / 2 + 0.45],
        }),
      );
  }

  const toWorld = new Matrix4().makeRotationY(def.rotY).setPosition(def.x, groundY, def.z);
  const solidGeo = mergeParts(solid).applyMatrix4(toWorld);
  const glowGeo = mergeParts(glow).applyMatrix4(toWorld);
  if (chimney) {
    const [cx, cy, cz] = chimney;
    const c = Math.cos(def.rotY);
    const s = Math.sin(def.rotY);
    chimney = [def.x + cx * c + cz * s, groundY + cy, def.z - cx * s + cz * c];
  }
  return { solid: solidGeo, glow: glowGeo, chimney };
}
