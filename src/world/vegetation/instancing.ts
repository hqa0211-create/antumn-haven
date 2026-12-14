import {
  type BufferGeometry,
  type Color,
  InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  Vector3,
  Euler,
} from 'three';
import type { Instance } from '../scatter';

const m = new Matrix4();
const p = new Vector3();
const q = new Quaternion();
const s = new Vector3();
const e = new Euler();

/** Where one scatter instance is drawn: a mesh and its instance index. */
export interface InstanceRef {
  readonly mesh: InstancedMesh;
  readonly index: number;
}

export interface InstancedOptions {
  readonly castShadow?: boolean;
  readonly receiveShadow?: boolean;
  readonly yOffset?: number;
  readonly tint?: (inst: Instance) => Color | null;
  readonly name?: string;
  /** Records where each item went, so it can be moved or hidden later. */
  readonly refs?: Map<Instance, InstanceRef[]>;
}

/** Creates an InstancedMesh from scatter instances (position, yaw, uniform scale, optional tint). */
export function instanced(
  geometry: BufferGeometry,
  material: Material,
  items: readonly Instance[],
  opts: InstancedOptions = {},
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, Math.max(items.length, 1));
  mesh.count = items.length;
  items.forEach((it, i) => {
    p.set(it.x, it.y + (opts.yOffset ?? 0), it.z);
    q.setFromEuler(e.set(0, it.rotY, 0));
    s.setScalar(it.scale);
    mesh.setMatrixAt(i, m.compose(p, q, s));
    const c = opts.tint?.(it);
    if (c) mesh.setColorAt(i, c);
    if (opts.refs) {
      let list = opts.refs.get(it);
      if (!list) opts.refs.set(it, (list = []));
      list.push({ mesh, index: i });
    }
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = opts.castShadow ?? false;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  mesh.matrixAutoUpdate = false;
  if (opts.name) mesh.name = opts.name;
  if (items.length > 0) mesh.computeBoundingSphere();
  return mesh;
}
