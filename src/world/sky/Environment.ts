import {
  BackSide,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  type Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { sharedUniforms } from '../../render/materials';
import type { QualityPreset } from '../../render/quality';
import type { SkyLighting } from './dayCycle';

/**
 * Lighting through the day (see `dayCycle.ts`): the sun (or the moon at night), a sky/ground
 * hemisphere light, haze fog and a gradient sky dome with a sun glow, stars and the moon. The shadow camera follows the player and snaps to shadow-map
 * texels so shadows don't shimmer while walking.
 */

export const PALETTE = {
  zenith: new Color(0x6f86c2),
  horizon: new Color(0xf6c58c),
  skyGround: new Color(0xe6a26a),
  fog: new Color(0xeab886),
  sun: new Color(0xffd39a),
  hemiSky: new Color(0xfde3bd),
  hemiGround: new Color(0x6d4a2c),
};

/** Direction *towards* the sun: low in the south-west, for long golden shadows. */
export const SUN_DIRECTION = new Vector3(-0.55, 0.62, 0.56).normalize();

const SHADOW_EXTENT = 30;

const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * p;
    gl_Position.z = gl_Position.w; // always at the far plane
  }
`;

const skyFragment = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uGround;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunVisible;
  uniform vec3 uMoonDir;
  uniform float uMoonVisible;
  uniform float uStars;
  uniform float uTime;
  varying vec3 vDir;

  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec3 d = normalize(vDir);
    float y = d.y;
    vec3 col = mix(uHorizon, uZenith, pow(smoothstep(-0.02, 0.65, y), 0.75));
    col = mix(col, uGround, smoothstep(0.0, -0.3, y));
    float s = max(dot(d, uSunDir), 0.0);
    col += uSunColor * uSunVisible * (pow(s, 900.0) * 3.0 + pow(s, 18.0) * 0.35 + pow(s, 4.0) * 0.12);

    // Stars: one candidate per cell of a grid on the sky sphere, twinkling gently.
    if (uStars > 0.001 && y > 0.0) {
      vec3 sp = d * 150.0;
      vec3 cell = floor(sp);
      float h = hash13(cell);
      if (h > 0.93) {
        vec3 c = cell + 0.5 + (vec3(hash13(cell + 7.1), hash13(cell + 3.7), hash13(cell + 1.3)) - 0.5) * 0.6;
        float r = length(sp - c);
        float size = 0.07 + 0.11 * hash13(cell + 9.2);
        float star = smoothstep(size, 0.0, r);
        float twinkle = 0.65 + 0.35 * sin(uTime * (1.2 + 2.5 * h) + h * 40.0);
        vec3 tint = mix(vec3(1.0, 0.86, 0.7), vec3(0.75, 0.85, 1.0), hash13(cell + 5.5));
        col += tint * star * twinkle * uStars * smoothstep(0.0, 0.25, y) * 1.6;
      }
    }

    // The moon: a soft pale disc with a faint halo.
    float m = max(dot(d, uMoonDir), 0.0);
    float disc = smoothstep(0.99955, 0.99975, m);
    col = mix(col, vec3(1.0, 0.97, 0.88) * 1.3, disc * uMoonVisible);
    col += vec3(0.55, 0.62, 0.9) * pow(m, 60.0) * 0.18 * uMoonVisible;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class Environment {
  readonly sun: DirectionalLight;
  readonly hemi: HemisphereLight;
  readonly sky: Mesh;
  readonly fog: Fog;
  private readonly texel = new Vector3();
  private readonly lightDir = SUN_DIRECTION.clone();
  private readonly skyMat: ShaderMaterial;

  constructor(
    private readonly scene: Scene,
    quality: QualityPreset,
  ) {
    this.fog = new Fog(PALETTE.fog.clone(), 38, quality.fogFar);
    scene.fog = this.fog;
    scene.background = PALETTE.horizon.clone();

    this.hemi = new HemisphereLight(PALETTE.hemiSky.clone(), PALETTE.hemiGround.clone(), 1.35);
    scene.add(this.hemi);

    this.sun = new DirectionalLight(PALETTE.sun.clone(), 2.7);
    this.sun.shadow.camera.left = -SHADOW_EXTENT;
    this.sun.shadow.camera.right = SHADOW_EXTENT;
    this.sun.shadow.camera.top = SHADOW_EXTENT;
    this.sun.shadow.camera.bottom = -SHADOW_EXTENT;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 140;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun);
    scene.add(this.sun.target);

    const skyMat = new ShaderMaterial({
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: PALETTE.zenith.clone() },
        uHorizon: { value: PALETTE.horizon.clone() },
        uGround: { value: PALETTE.skyGround.clone() },
        uSunDir: { value: SUN_DIRECTION.clone() },
        uSunColor: { value: PALETTE.sun.clone() },
        uSunVisible: { value: 1 },
        uMoonDir: { value: new Vector3(0, -1, 0) },
        uMoonVisible: { value: 0 },
        uStars: { value: 0 },
        uTime: sharedUniforms.uTime,
      },
    });
    this.skyMat = skyMat;
    this.sky = new Mesh(new SphereGeometry(400, 32, 16), skyMat);
    this.sky.name = 'sky';
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    scene.add(this.sky);

    this.applyQuality(quality);
  }

  applyQuality(q: QualityPreset): void {
    this.sun.castShadow = q.shadows;
    if (this.sun.shadow.mapSize.x !== q.shadowMapSize) {
      this.sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.sun.shadow.radius = q.softShadows ? 3 : 1;
    this.fog.far = q.fogFar;
    this.fog.near = q.fogFar * 0.3;
  }

  /** Keeps the sun's shadow frustum centred on the player. */
  follow(target: Vector3, cameraPosition: Vector3): void {
    const worldPerTexel = (SHADOW_EXTENT * 2) / this.sun.shadow.mapSize.x;
    this.texel.set(
      Math.round(target.x / worldPerTexel) * worldPerTexel,
      target.y,
      Math.round(target.z / worldPerTexel) * worldPerTexel,
    );
    this.sun.target.position.copy(this.texel);
    this.sun.position.copy(this.texel).addScaledVector(this.lightDir, 70);
    this.sun.target.updateMatrixWorld();
    this.sky.position.copy(cameraPosition);
  }

  /** Applies the lighting for the current time of day. */
  setLighting(l: SkyLighting): void {
    const u = this.skyMat.uniforms;
    (u.uZenith!.value as Color).copy(l.zenith);
    (u.uHorizon!.value as Color).copy(l.horizon);
    (u.uGround!.value as Color).copy(l.skyGround);
    (u.uSunDir!.value as Vector3).copy(l.sunDir);
    (u.uSunColor!.value as Color).copy(l.light);
    u.uSunVisible!.value = l.sunVisible;
    (u.uMoonDir!.value as Vector3).copy(l.moonDir);
    u.uMoonVisible!.value = l.moonVisible;
    u.uStars!.value = l.stars;
    this.fog.color.copy(l.fog);
    (this.scene.background as Color).copy(l.horizon);
    this.sun.color.copy(l.light);
    this.sun.intensity = l.lightIntensity;
    this.lightDir.copy(l.lightDir);
    this.hemi.color.copy(l.hemiSky);
    this.hemi.groundColor.copy(l.hemiGround);
    this.hemi.intensity = l.hemiIntensity;
  }

  dispose(): void {
    this.sky.geometry.dispose();
    (this.sky.material as ShaderMaterial).dispose();
    this.sun.shadow.map?.dispose();
    this.scene.remove(this.sky, this.sun, this.sun.target, this.hemi);
  }
}
