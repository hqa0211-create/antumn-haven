import {
  type BufferGeometry,
  Color,
  type ColorRepresentation,
  Euler,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rng } from '../core/rng';

/**
 * Helpers for building procedural low-poly models out of primitives: each part gets a vertex
 * colour, a transform, and all parts are merged into one geometry → one draw call per model.
 */

export interface PartTransform {
  readonly pos?: readonly [number, number, number];
  readonly rot?: readonly [number, number, number];
  readonly scale?: readonly [number, number, number] | number;
}

const tmpColor = new Color();
const m4 = new Matrix4();
const q = new Quaternion();
const e = new Euler();
const vPos = new Vector3();
const vScale = new Vector3();

/** Converts to non-indexed, applies a transform and paints a uniform (or per-vertex) colour. */
export function part(
  geo: BufferGeometry,
  color: ColorRepresentation | ((x: number, y: number, z: number) => ColorRepresentation),
  t: PartTransform = {},
): BufferGeometry {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.deleteAttribute('uv');
  const s = t.scale ?? 1;
  vScale.set(...(typeof s === 'number' ? ([s, s, s] as const) : s));
  e.set(...(t.rot ?? ([0, 0, 0] as const)));
  q.setFromEuler(e);
  vPos.set(...(t.pos ?? ([0, 0, 0] as const)));
  m4.compose(vPos, q, vScale);
  g.applyMatrix4(m4);

  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  if (typeof color === 'function') {
    for (let i = 0; i < pos.count; i++) {
      tmpColor.set(color(pos.getX(i), pos.getY(i), pos.getZ(i)));
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }
  } else {
    tmpColor.set(color);
    for (let i = 0; i < pos.count; i++) {
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }
  }
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  g = g.attributes.normal ? g : (g.computeVertexNormals(), g);
  return g;
}

/** Merges painted parts into one geometry (all parts must come from `part`). */
export function mergeParts(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('mergeParts: incompatible geometry attributes');
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Randomly displaces vertices for an organic, hand-made look. Coincident vertices move together
 * (keyed by rounded position), so closed shapes stay closed.
 */
export function jitter(geo: BufferGeometry, amount: number, rng: Rng): BufferGeometry {
  const pos = geo.getAttribute('position');
  const offsets = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let o = offsets.get(k);
    if (!o) {
      o = [(rng() - 0.5) * amount, (rng() - 0.5) * amount, (rng() - 0.5) * amount];
      offsets.set(k, o);
    }
    pos.setXYZ(i, pos.getX(i) + o[0], pos.getY(i) + o[1], pos.getZ(i) + o[2]);
  }
  pos.needsUpdate = true;
  return geo;
}

/** Linear-space colour from an sRGB hex (for direct attribute writes). */
export const srgb = (hex: number): Color => new Color(hex);

/** Mixes two colours into `out`. */
export function mixColor(out: Color, a: Color, b: Color, t: number): Color {
  out.r = a.r + (b.r - a.r) * t;
  out.g = a.g + (b.g - a.g) * t;
  out.b = a.b + (b.b - a.b) * t;
  return out;
}
