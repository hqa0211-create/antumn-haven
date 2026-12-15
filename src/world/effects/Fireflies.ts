import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Points,
  ShaderMaterial,
  type Vector3,
} from 'three';
import { createRng } from '../../core/rng';
import { sharedUniforms } from '../../render/materials';

/**
 * Fireflies drifting low over the grass around the player at night. One draw call of points,
 * animated in the vertex shader; hidden entirely by day.
 */

const COUNT = 70;
const BOX = 28;

const vertexShader = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime;
  uniform vec3 uCenter;
  uniform float uSize;
  uniform float uGround;
  varying float vGlow;
  void main() {
    float t = uTime * (0.25 + aSeed.w * 0.25);
    vec3 p = vec3(aSeed.x, 0.0, aSeed.z) * ${BOX.toFixed(1)};
    p.x += sin(t * 1.7 + aSeed.y * 6.0) * 2.0 + t * 0.4;
    p.z += cos(t * 1.3 + aSeed.x * 6.0) * 2.0;
    vec3 rel = mod(p - uCenter + ${(BOX / 2).toFixed(1)}, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
    vec3 world = uCenter + rel;
    world.y = uGround + 0.4 + aSeed.y * 1.6 + sin(t * 2.3 + aSeed.z * 9.0) * 0.3;
    // Each one blinks slowly, out of step with the others.
    float blink = sin(uTime * (1.4 + aSeed.w) + aSeed.x * 20.0);
    vGlow = smoothstep(-0.2, 0.9, blink);
    // Fade out towards the edge of the box so none pop in or out.
    vGlow *= 1.0 - smoothstep(${(BOX * 0.35).toFixed(1)}, ${(BOX * 0.5).toFixed(1)}, length(rel.xz));
    vec4 mv = viewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.6 + 0.4 * vGlow) / -mv.z;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uIntensity;
  varying float vGlow;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float a = smoothstep(0.5, 0.0, d);
    a = a * a;
    gl_FragColor = vec4(vec3(1.0, 0.92, 0.45) * a * vGlow * uIntensity, 1.0);
  }
`;

export class Fireflies {
  readonly points: Points;
  private readonly material: ShaderMaterial;

  constructor(pixelRatio: number) {
    const rng = createRng(77);
    const pos = new Float32Array(COUNT * 3);
    const seeds = new Float32Array(COUNT * 4);
    for (let i = 0; i < COUNT; i++) {
      seeds[i * 4] = rng() - 0.5;
      seeds[i * 4 + 1] = rng();
      seeds[i * 4 + 2] = rng() - 0.5;
      seeds[i * 4 + 3] = rng();
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new Float32BufferAttribute(seeds, 4));
    this.material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uTime: sharedUniforms.uTime,
        uCenter: { value: null as Vector3 | null },
        uSize: { value: 480 * pixelRatio },
        uGround: { value: 0 },
        uIntensity: { value: 0 },
      },
    });
    this.points = new Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.name = 'fireflies';
  }

  /** @param night 0 (day) .. 1 (night) */
  update(focus: Vector3, groundY: number, night: number, pixelRatio: number): void {
    this.points.visible = night > 0.02;
    if (!this.points.visible) return;
    const u = this.material.uniforms;
    u.uCenter!.value = focus;
    u.uGround!.value = groundY;
    u.uIntensity!.value = night * 1.6;
    u.uSize!.value = 480 * pixelRatio;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
