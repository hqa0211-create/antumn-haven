/**
 * Graphics quality presets. All values are budgets the renderer and world systems read; they
 * can be switched at runtime from Settings (except antialiasing, which applies on next launch).
 */
export type QualityLevel = 'performance' | 'balanced' | 'beautiful';
export type QualitySetting = QualityLevel | 'auto';

export const QUALITY_LEVELS: readonly QualityLevel[] = ['performance', 'balanced', 'beautiful'];

export interface QualityPreset {
  readonly level: QualityLevel;
  readonly label: string;
  /** Starting render pixel ratio (capped by the device's own pixel ratio). */
  readonly pixelRatio: number;
  /** Range adaptive resolution may move within. */
  readonly minPixelRatio: number;
  readonly maxPixelRatio: number;
  readonly antialias: boolean;
  readonly shadows: boolean;
  readonly shadowMapSize: number;
  readonly softShadows: boolean;
  /** Fraction of grass tufts drawn (0..1). */
  readonly grassDensity: number;
  /** Grass and flowers are only drawn within this distance of the player. */
  readonly grassRadius: number;
  /** Trees switch to their simplified mesh beyond this camera distance. */
  readonly treeLodDistance: number;
  /** Vegetation cells beyond this distance from the player are hidden. */
  readonly drawDistance: number;
  readonly fogFar: number;
  readonly fallingLeaves: number;
  /** Point lights that lanterns and lamps cast at night (nearest to the player). */
  readonly lanternLights: number;
}

export const QUALITY_PRESETS: Readonly<Record<QualityLevel, QualityPreset>> = {
  performance: {
    level: 'performance',
    label: 'Performance',
    pixelRatio: 1,
    minPixelRatio: 0.75,
    maxPixelRatio: 1.1,
    antialias: false,
    shadows: false,
    shadowMapSize: 512,
    softShadows: false,
    grassDensity: 0.35,
    grassRadius: 16,
    treeLodDistance: 30,
    drawDistance: 70,
    fogFar: 95,
    fallingLeaves: 60,
    lanternLights: 1,
  },
  balanced: {
    level: 'balanced',
    label: 'Balanced',
    pixelRatio: 1.3,
    minPixelRatio: 0.9,
    maxPixelRatio: 1.5,
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    softShadows: false,
    grassDensity: 0.65,
    grassRadius: 24,
    treeLodDistance: 42,
    drawDistance: 90,
    fogFar: 120,
    fallingLeaves: 140,
    lanternLights: 3,
  },
  beautiful: {
    level: 'beautiful',
    label: 'Beautiful',
    pixelRatio: 1.6,
    minPixelRatio: 1,
    maxPixelRatio: 2,
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    softShadows: true,
    grassDensity: 1,
    grassRadius: 32,
    treeLodDistance: 56,
    drawDistance: 120,
    fogFar: 150,
    fallingLeaves: 240,
    lanternLights: 5,
  },
};

export interface DeviceHints {
  readonly isIPad: boolean;
  readonly isTouch: boolean;
  readonly hardwareConcurrency: number | null;
}

/** Default preset when the player has chosen "Auto". */
export function pickDefaultQuality(d: DeviceHints): QualityLevel {
  if (d.isIPad || !d.isTouch) return 'beautiful';
  // Phones: modern ones (6+ cores) handle Balanced; older ones get Performance.
  return (d.hardwareConcurrency ?? 4) >= 6 ? 'balanced' : 'performance';
}

export function resolveQuality(setting: QualitySetting, d: DeviceHints): QualityPreset {
  return QUALITY_PRESETS[setting === 'auto' ? pickDefaultQuality(d) : setting];
}
