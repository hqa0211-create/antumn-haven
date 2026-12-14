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
import type { QualityPreset } from '../../render/quality';

/**
 * Golden-hour autumn lighting: low warm sun, sky/ground hemisphere light, warm haze fog and a
 * gradient sky dome with a sun glow. The shadow camera follows the player and snaps to shadow-map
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
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float y = d.y;
    vec3 col = mix(uHorizon, uZenith, pow(smoothstep(-0.02, 0.65, y), 0.75));
    col = mix(col, uGround, smoothstep(0.0, -0.3, y));
    float s = max(dot(d, uSunDir), 0.0);
    col += uSunColor * (pow(s, 900.0) * 3.0 + pow(s, 18.0) * 0.35 + pow(s, 4.0) * 0.12);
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

  constructor(
    private readonly scene: Scene,
    quality: QualityPreset,
  ) {
    this.fog = new Fog(PALETTE.fog, 38, quality.fogFar);
    scene.fog = this.fog;
    scene.background = PALETTE.horizon.clone();

    this.hemi = new HemisphereLight(PALETTE.hemiSky, PALETTE.hemiGround, 1.35);
    scene.add(this.hemi);

    this.sun = new DirectionalLight(PALETTE.sun, 2.7);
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
        uZenith: { value: PALETTE.zenith },
        uHorizon: { value: PALETTE.horizon },
        uGround: { value: PALETTE.skyGround },
        uSunDir: { value: SUN_DIRECTION },
        uSunColor: { value: PALETTE.sun },
      },
    });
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
    this.sun.position.copy(this.texel).addScaledVector(SUN_DIRECTION, 70);
    this.sun.target.updateMatrixWorld();
    this.sky.position.copy(cameraPosition);
  }

  dispose(): void {
    this.sky.geometry.dispose();
    (this.sky.material as ShaderMaterial).dispose();
    this.sun.shadow.map?.dispose();
    this.scene.remove(this.sky, this.sun, this.sun.target, this.hemi);
  }
}
