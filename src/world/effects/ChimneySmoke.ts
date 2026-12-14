import {
  Color,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';

/** A few soft puffs rising from the cottage chimney (one instanced draw call). */
export class ChimneySmoke {
  readonly mesh: InstancedMesh;
  private readonly m = new Matrix4();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  private readonly q = new Quaternion();
  private readonly count = 7;

  constructor(private readonly origin: Vector3) {
    const mat = new MeshLambertMaterial({
      color: new Color(0xf3e9dc),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      flatShading: true,
    });
    this.mesh = new InstancedMesh(new IcosahedronGeometry(0.32, 0), mat, this.count);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'chimney-smoke';
    this.update(0);
  }

  update(time: number): void {
    for (let i = 0; i < this.count; i++) {
      const t = (time * 0.18 + i / this.count) % 1;
      const size = Math.sin(t * Math.PI) * (0.7 + t * 1.2);
      this.p.set(
        this.origin.x + t * 1.6 + Math.sin(time * 0.7 + i) * 0.15,
        this.origin.y + t * 4.2,
        this.origin.z + t * 0.6,
      );
      this.s.setScalar(Math.max(size, 0.001));
      this.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshLambertMaterial).dispose();
  }
}
