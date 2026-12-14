import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three';
import { closestOnPolyline } from '../../core/math';
import { sharedUniforms } from '../../render/materials';
import { RIVER, WATER_LEVEL, WORLD_HALF } from '../layout/valley';
import type { Heightfield } from '../terrain/heightfield';

/**
 * One lightweight water surface for the lake, the river and the glade pond. Only grid cells
 * where the terrain dips below the water level get geometry. Per-vertex attributes:
 *  - aDepth: water depth (shallow → turquoise, deep → blue-green, shore → foam + transparency)
 *  - aFlow:  current direction (river flows toward the lake; the lake is calm)
 * No extra render passes: no reflection or depth textures, which keeps it cheap on mobile.
 */

const vertexShader = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  attribute float aDepth;
  attribute vec2 aFlow;
  uniform float uTime;
  varying float vDepth;
  varying vec2 vFlow;
  varying vec3 vWorld;
  void main() {
    vDepth = aDepth;
    vFlow = aFlow;
    vec3 p = position;
    p.y += sin(p.x * 0.6 + uTime * 1.1) * 0.025 + cos(p.z * 0.5 + uTime * 0.9) * 0.025;
    vec4 world = modelMatrix * vec4(p, 1.0);
    vWorld = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform float uTime;
  uniform vec3 uShallow;
  uniform vec3 uDeep;
  uniform vec3 uSky;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uLight;
  varying float vDepth;
  varying vec2 vFlow;
  varying vec3 vWorld;

  vec2 waveGrad(vec2 p, float t) {
    vec2 g = vec2(0.0);
    g += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 1.7 + t * 1.3) * 0.5;
    g += vec2(-0.5, 0.9) * cos(dot(p, vec2(-0.5, 0.9)) * 2.9 + t * 1.9) * 0.3;
    g += vec2(0.95, -0.3) * cos(dot(p, vec2(0.95, -0.3)) * 5.3 + t * 2.7) * 0.15;
    return g;
  }

  void main() {
    float depth = max(vDepth, 0.0);
    vec2 p = vWorld.xz - vFlow * uTime * 1.4;
    vec2 g = waveGrad(p, uTime);
    vec3 n = normalize(vec3(-g.x * 0.12, 1.0, -g.y * 0.12));
    vec3 v = normalize(cameraPosition - vWorld);

    vec3 col = mix(uShallow, uDeep, smoothstep(0.1, 1.8, depth));
    // Dims faster than the land as night falls, taking on the colour of the night sky.
    col = mix(col * uLight * uLight, uSky * 0.7, (1.0 - uLight) * 0.5);
    float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    col = mix(col, uSky, fresnel * 0.55 + 0.08);
    vec3 h = normalize(uSunDir + v);
    col += uSunColor * pow(max(dot(n, h), 0.0), 140.0) * 1.6 * uLight;

    // Soft foam where the water meets the shore, gently pulsing.
    float foamBand = 1.0 - smoothstep(0.0, 0.22, depth);
    float foam = foamBand * (0.55 + 0.45 * sin(uTime * 2.0 + vWorld.x * 2.3 + vWorld.z * 1.7));
    col = mix(col, vec3(1.0, 0.97, 0.9) * uLight, foam * 0.6);

    float alpha = mix(0.35, 0.9, smoothstep(0.0, 0.6, depth));
    // At night the water reads as dark and glassy rather than showing the riverbed.
    alpha = mix(alpha, 0.94, (1.0 - uLight) * 0.85);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export interface WaterHandle {
  readonly mesh: Mesh;
  readonly material: ShaderMaterial;
  setSun(dir: Vector3, color: Color): void;
  /** The sky colour the water mirrors, and how bright the scene is (1 = full day). */
  setSky(color: Color, light: number): void;
}

export function createWater(hf: Heightfield, cellSize = 1): WaterHandle {
  const n = Math.round((WORLD_HALF * 2) / cellSize);
  const vertexIndex = new Map<number, number>();
  const positions: number[] = [];
  const depths: number[] = [];
  const flows: number[] = [];
  const indices: number[] = [];

  const vertex = (i: number, j: number): number => {
    const key = j * (n + 1) + i;
    const existing = vertexIndex.get(key);
    if (existing !== undefined) return existing;
    const x = -WORLD_HALF + i * cellSize;
    const z = -WORLD_HALF + j * cellSize;
    const idx = positions.length / 3;
    positions.push(x, WATER_LEVEL, z);
    depths.push(WATER_LEVEL - hf.sample(x, z));
    const hit = closestOnPolyline(x, z, RIVER.points);
    let fx = 0;
    let fz = 0;
    if (hit.distance < RIVER.halfWidth + 3) {
      const a = RIVER.points[hit.segment]!;
      const b = RIVER.points[hit.segment + 1]!;
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const s = 1 - Math.min(hit.distance / (RIVER.halfWidth + 3), 1);
      fx = ((b.x - a.x) / len) * (0.25 + 0.75 * s);
      fz = ((b.z - a.z) / len) * (0.25 + 0.75 * s);
    }
    flows.push(fx, fz);
    vertexIndex.set(key, idx);
    return idx;
  };

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -WORLD_HALF + i * cellSize;
      const z = -WORLD_HALF + j * cellSize;
      const minH = Math.min(
        hf.sample(x, z),
        hf.sample(x + cellSize, z),
        hf.sample(x, z + cellSize),
        hf.sample(x + cellSize, z + cellSize),
      );
      if (minH > WATER_LEVEL + 0.05) continue;
      const a = vertex(i, j);
      const b = vertex(i + 1, j);
      const c = vertex(i, j + 1);
      const d = vertex(i + 1, j + 1);
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('aDepth', new Float32BufferAttribute(depths, 1));
  geo.setAttribute('aFlow', new Float32BufferAttribute(flows, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();

  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        uShallow: { value: new Color(0x5fb5a8) },
        uDeep: { value: new Color(0x1d4f5e) },
        uSky: { value: new Color(0xf2c48a) },
        uSunDir: { value: new Vector3(0, 1, 0) },
        uSunColor: { value: new Color(0xffd9a0) },
        uLight: { value: 1 },
      },
    ]),
  });
  material.uniforms.uTime = sharedUniforms.uTime;

  const mesh = new Mesh(geo, material);
  mesh.name = 'water';
  mesh.renderOrder = 1;
  mesh.matrixAutoUpdate = false;

  return {
    mesh,
    material,
    setSun(dir, color) {
      (material.uniforms.uSunDir!.value as Vector3).copy(dir).normalize();
      (material.uniforms.uSunColor!.value as Color).copy(color);
    },
    setSky(color, light) {
      (material.uniforms.uSky!.value as Color).copy(color);
      material.uniforms.uLight!.value = light;
    },
  };
}
