import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three';
import { createRng } from '../../core/rng';
import { sharedUniforms } from '../../render/materials';

/**
 * Autumn leaves drifting down around the player. Entirely animated on the GPU: each leaf has a
 * random seed and the vertex shader computes its fall, drift, flutter and wrap-around inside a box
 * that follows the camera's focus point. CPU cost: one uniform update per frame.
 */

const MAX_LEAVES = 320;
const BOX = new Vector3(44, 16, 44);

const vertexShader = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  attribute vec4 aSeed;
  attribute vec3 aColor;
  uniform float uTime;
  uniform vec3 uCenter;
  uniform vec3 uBox;
  varying vec3 vColor;
  varying float vShade;

  mat3 rotXYZ(vec3 a) {
    vec3 s = sin(a), c = cos(a);
    return mat3(c.y*c.z, c.y*s.z, -s.y,
                s.x*s.y*c.z - c.x*s.z, s.x*s.y*s.z + c.x*c.z, s.x*c.y,
                c.x*s.y*c.z + s.x*s.z, c.x*s.y*s.z - s.x*c.z, c.x*c.y);
  }

  void main() {
    float t = uTime * (0.55 + aSeed.w * 0.5);
    vec3 start = aSeed.xyz * uBox;
    vec3 p = start + vec3(t * 0.9 + sin(t * 1.3 + aSeed.w * 9.0) * 1.2, -t * 1.1, t * 0.35 + cos(t * 0.9 + aSeed.x * 7.0) * 0.8);
    // Wrap inside a box centred on the player so leaves are always around.
    vec3 rel = mod(p - uCenter + uBox * 0.5, uBox) - uBox * 0.5;
    vec3 world = uCenter + rel + vec3(0.0, uBox.y * 0.35, 0.0);
    vec3 ang = vec3(t * 2.1 + aSeed.x * 6.0, t * 1.4 + aSeed.y * 6.0, t * 1.7 + aSeed.z * 6.0);
    mat3 r = rotXYZ(ang);
    vec3 local = r * (position * (0.8 + aSeed.w * 0.6));
    vShade = 0.75 + 0.25 * abs((r * vec3(0.0, 1.0, 0.0)).y);
    vColor = aColor;
    vec4 mvPosition = viewMatrix * vec4(world + local, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  varying vec3 vColor;
  varying float vShade;
  void main() {
    gl_FragColor = vec4(vColor * vShade, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function leafShape(): BufferGeometry {
  // A small diamond leaf (two triangles), 18 cm long.
  const g = new BufferGeometry();
  g.setAttribute(
    'position',
    new Float32BufferAttribute(
      [0, 0, -0.09, 0.06, 0, 0, 0, 0, 0.09, 0, 0, -0.09, 0, 0, 0.09, -0.06, 0, 0],
      3,
    ),
  );
  return g;
}

export class FallingLeaves {
  readonly mesh: InstancedMesh;
  private readonly material: ShaderMaterial;

  constructor(count: number) {
    const geo = leafShape();
    const rng = createRng(2024);
    const seeds = new Float32Array(MAX_LEAVES * 4);
    const colors = new Float32Array(MAX_LEAVES * 3);
    const palette = [0xe8742a, 0xd94f1e, 0xf2a93b, 0xc8401f, 0xf5c451, 0xb8562a].map(
      (h) => new Color(h),
    );
    for (let i = 0; i < MAX_LEAVES; i++) {
      seeds.set([rng(), rng(), rng(), rng()], i * 4);
      const c = palette[Math.floor(rng() * palette.length)]!;
      colors.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));
    geo.setAttribute('aColor', new InstancedBufferAttribute(colors, 3));

    this.material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: DoubleSide,
      fog: true,
      uniforms: UniformsUtils.merge([
        UniformsLib.fog,
        { uCenter: { value: new Vector3() }, uBox: { value: BOX.clone() } },
      ]),
    });
    this.material.uniforms.uTime = sharedUniforms.uTime;
    this.mesh = new InstancedMesh(geo, this.material, MAX_LEAVES);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'falling-leaves';
    this.setCount(count);
  }

  setCount(count: number): void {
    this.mesh.count = Math.min(Math.max(count, 0), MAX_LEAVES);
    this.mesh.visible = this.mesh.count > 0;
  }

  update(center: Vector3): void {
    (this.material.uniforms.uCenter!.value as Vector3).copy(center);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
