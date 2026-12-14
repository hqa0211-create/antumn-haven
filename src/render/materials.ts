import {
  MeshBasicMaterial,
  MeshLambertMaterial,
  type WebGLProgramParametersWithUniforms,
} from 'three';

/**
 * Shared materials. Almost every model in the valley uses vertex colours on one of these, so
 * the whole world renders with a handful of shader programs and few state changes.
 */

/** Global uniforms updated once per frame. */
export const sharedUniforms = {
  uTime: { value: 0 },
};

export interface WindOptions {
  /** Local-space height where sway starts. */
  readonly start: number;
  /** Sway amount per metre above `start`. */
  readonly strength: number;
}

/** Adds gentle wind sway to an instanced vertex-coloured material. */
function addWind(material: MeshLambertMaterial, name: string, wind: WindOptions): void {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ahInst = instanceMatrix[3].xyz;
        #else
          vec3 ahInst = vec3(0.0);
        #endif
        float ahSway = max(position.y - ${wind.start.toFixed(3)}, 0.0) * ${wind.strength.toFixed(4)};
        float ahPh = uTime * 1.7 + ahInst.x * 0.31 + ahInst.z * 0.23;
        transformed.x += (sin(ahPh) + 0.35 * sin(ahPh * 2.3)) * ahSway;
        transformed.z += cos(ahPh * 0.83) * ahSway * 0.6;`,
      );
  };
  material.customProgramCacheKey = () => name;
}

export function createMaterials() {
  /** Faceted props: rocks, buildings, terrain. */
  const flat = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  /** Smooth vertex-coloured props (pumpkins, character-like round shapes). */
  const smooth = new MeshLambertMaterial({ vertexColors: true });

  const foliage = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  addWind(foliage, 'ah-foliage', { start: 1.2, strength: 0.035 });

  const grass = new MeshLambertMaterial({ vertexColors: true });
  addWind(grass, 'ah-grass', { start: 0, strength: 0.22 });

  /** Crops: faceted like the rest of the valley, with a gentle sway. */
  const crop = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  addWind(crop, 'ah-crop', { start: 0.1, strength: 0.045 });

  /** Warm window light / lanterns / glowing mushrooms: unlit, so they read at dusk. */
  const glow = new MeshBasicMaterial({ vertexColors: true });

  return { flat, smooth, foliage, grass, crop, glow };
}

export type WorldMaterials = ReturnType<typeof createMaterials>;
