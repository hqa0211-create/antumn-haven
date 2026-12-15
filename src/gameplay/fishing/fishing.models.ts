import { type BufferGeometry, ConeGeometry, CylinderGeometry, SphereGeometry } from 'three';
import { FISH, type FishId, type FishLook } from '../../data/fish';
import { mergeParts, part } from '../../render/geometry';

/**
 * Fishing models: the bobber and one low-poly fish per species (built from its colours and
 * markings). Vertex-coloured like the rest of the valley. Fish are 1 unit long, head toward +z;
 * the view scales them to their caught size.
 */

export function bobberGeometry(): BufferGeometry {
  // Oversized (a real one is a few cm) so it reads from the game camera.
  return mergeParts([
    part(new SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xe0392a),
    part(new SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0xf6f1e6),
    part(new CylinderGeometry(0.018, 0.018, 0.15, 5), 0x2e2a26, { pos: [0, 0.17, 0] }),
  ]);
}

/** Cheap deterministic hash in [0, 1) for spot patterns. */
const hash = (x: number, y: number, z: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

function bodyColor(look: FishLook): (x: number, y: number, z: number) => number {
  const d = look.depth;
  return (x, y, z) => {
    if (y < -d * 0.12) return look.belly;
    switch (look.pattern) {
      case 'bars':
        if (Math.sin(z * 26) > 0.45 && z < 0.3) return look.accent;
        break;
      case 'spots':
        if (hash(Math.round(x * 40), Math.round(y * 40), Math.round(z * 40)) > 0.72)
          return look.accent;
        break;
      case 'stripe':
        if (Math.abs(y + d * 0.02) < d * 0.11) return look.accent;
        break;
      case 'shine':
        if (z < -0.05 && Math.sin(z * 18 + y * 9) > 0.6) return look.accent;
        break;
      case 'plain':
        break;
    }
    return y > d * 0.3 ? shade(look.body, 0.82) : look.body;
  };
}

function shade(color: number, k: number): number {
  const r = Math.round(((color >> 16) & 255) * k);
  const g = Math.round(((color >> 8) & 255) * k);
  const b = Math.round((color & 255) * k);
  return (r << 16) | (g << 8) | b;
}

export function fishGeometry(id: FishId): BufferGeometry {
  const look = FISH[id].look;
  const d = look.depth;
  const parts = [
    part(new SphereGeometry(0.5, 20, 12), bodyColor(look), { scale: [0.17, d, 1] }),
    // Tail fin: a flattened four-sided cone pointing back.
    part(new ConeGeometry(d * 0.55, 0.32, 4), look.fin, {
      pos: [0, 0, -0.58],
      rot: [Math.PI / 2, 0, 0],
      scale: [0.18, 1, 1],
    }),
    // Dorsal and belly fins.
    part(new ConeGeometry(0.1, d * 0.45, 4), look.fin, {
      pos: [0, d * 0.5, -0.05],
      rot: [-0.5, 0, 0],
      scale: [0.2, 1, 1.6],
    }),
    part(new ConeGeometry(0.06, d * 0.25, 4), look.fin, {
      pos: [0, -d * 0.48, -0.12],
      rot: [Math.PI + 0.4, 0, 0],
      scale: [0.2, 1, 1.4],
    }),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      part(new SphereGeometry(0.035, 6, 4), 0x1d1a18, { pos: [s * 0.075, d * 0.1, 0.33] }),
      part(new SphereGeometry(0.05, 5, 4), look.fin, {
        pos: [s * 0.09, -d * 0.12, 0.16],
        scale: [0.25, 0.6, 1.4],
      }),
    );
  }
  // Whiskers for the catfish.
  if (id === 'catfish')
    for (const s of [-1, 1])
      parts.push(
        part(new CylinderGeometry(0.008, 0.004, 0.22, 3), 0x3a332c, {
          pos: [s * 0.07, -0.02, 0.5],
          rot: [1.2, 0, s * 0.6],
        }),
      );
  return mergeParts(parts);
}
