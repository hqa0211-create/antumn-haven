import { Color, Vector3 } from 'three';
import { DAWN, NIGHTFALL } from '../../gameplay/time/time.system';

/**
 * Lighting through the day: colour keyframes by hour, blended smoothly, plus the sun's and the
 * moon's paths. The afternoon keyframe at 16:45 is the valley's signature golden-hour look.
 */

export interface SkyLighting {
  readonly zenith: Color;
  readonly horizon: Color;
  readonly skyGround: Color;
  readonly fog: Color;
  /** Colour and intensity of the directional light (the sun by day, the moon by night). */
  readonly light: Color;
  lightIntensity: number;
  /** Direction *towards* the light (normalised, kept a little above the horizon for shadows). */
  readonly lightDir: Vector3;
  /** Where the sun and moon discs are drawn in the sky. */
  readonly sunDir: Vector3;
  readonly moonDir: Vector3;
  readonly hemiSky: Color;
  readonly hemiGround: Color;
  hemiIntensity: number;
  /** 0 = day sky, 1 = full starry night. */
  stars: number;
  /** 0 = lanterns off (day), 1 = lanterns at full glow. */
  lamps: number;
  /** How visible the sun disc is (0 below the horizon). */
  sunVisible: number;
  moonVisible: number;
}

interface Key {
  readonly h: number;
  readonly zenith: number;
  readonly horizon: number;
  readonly skyGround: number;
  readonly fog: number;
  readonly light: number;
  readonly lightI: number;
  readonly hemiSky: number;
  readonly hemiGround: number;
  readonly hemiI: number;
}

const NIGHT: Omit<Key, 'h'> = {
  zenith: 0x0d1533,
  horizon: 0x27325c,
  skyGround: 0x1d2440,
  fog: 0x222b48,
  light: 0xb4c4ff,
  lightI: 0.85,
  hemiSky: 0x6674ad,
  hemiGround: 0x30261e,
  hemiI: 1.15,
};

/** Keyframes in hours (0..24). The list wraps around midnight. */
const KEYS: readonly Key[] = [
  { h: 0, ...NIGHT },
  { h: 4.6, ...NIGHT },
  {
    h: 5.5,
    zenith: 0x1f2c5c,
    horizon: 0x8a6a8e,
    skyGround: 0x463a55,
    fog: 0x5a5470,
    light: 0xb5b8ff,
    lightI: 0.35,
    hemiSky: 0x7b7aa8,
    hemiGround: 0x34281e,
    hemiI: 0.85,
  },
  {
    h: 6,
    zenith: 0x3a4f8c,
    horizon: 0xe9a27e,
    skyGround: 0x9a6c62,
    fog: 0xc59a8a,
    light: 0xffb27a,
    lightI: 0.25,
    hemiSky: 0xc9a9b8,
    hemiGround: 0x4a3426,
    hemiI: 0.95,
  },
  {
    h: 7,
    zenith: 0x5f84c8,
    horizon: 0xf6c49a,
    skyGround: 0xd6a07c,
    fog: 0xebc39e,
    light: 0xffd2a0,
    lightI: 2.0,
    hemiSky: 0xf6dcc4,
    hemiGround: 0x5e4430,
    hemiI: 1.2,
  },
  {
    h: 9,
    zenith: 0x6694d6,
    horizon: 0xf4dab6,
    skyGround: 0xe2b384,
    fog: 0xecd0aa,
    light: 0xffeccc,
    lightI: 2.6,
    hemiSky: 0xfdeed6,
    hemiGround: 0x6a4e34,
    hemiI: 1.35,
  },
  {
    h: 12.5,
    zenith: 0x5e90da,
    horizon: 0xf0dcc0,
    skyGround: 0xe0b48a,
    fog: 0xe8d2b0,
    light: 0xfff2dc,
    lightI: 2.9,
    hemiSky: 0xfdf0dc,
    hemiGround: 0x6d5034,
    hemiI: 1.4,
  },
  {
    h: 15,
    zenith: 0x6a8ccc,
    horizon: 0xf4d0a0,
    skyGround: 0xe4a874,
    fog: 0xecc394,
    light: 0xffdcae,
    lightI: 2.8,
    hemiSky: 0xfde6c4,
    hemiGround: 0x6d4c2e,
    hemiI: 1.37,
  },
  // Golden hour: the valley's signature look.
  {
    h: 16.75,
    zenith: 0x6f86c2,
    horizon: 0xf6c58c,
    skyGround: 0xe6a26a,
    fog: 0xeab886,
    light: 0xffd39a,
    lightI: 2.7,
    hemiSky: 0xfde3bd,
    hemiGround: 0x6d4a2c,
    hemiI: 1.35,
  },
  {
    h: 18.4,
    zenith: 0x5f68aa,
    horizon: 0xf9ab6a,
    skyGround: 0xd08a5e,
    fog: 0xe8a77a,
    light: 0xffb070,
    lightI: 2.2,
    hemiSky: 0xf8d2b4,
    hemiGround: 0x60412c,
    hemiI: 1.3,
  },
  {
    h: 19.4,
    zenith: 0x373f7a,
    horizon: 0xd8806e,
    skyGround: 0x845866,
    fog: 0xa47680,
    light: 0xff9466,
    lightI: 0.9,
    hemiSky: 0xb29ec4,
    hemiGround: 0x42302a,
    hemiI: 1.15,
  },
  {
    h: 20,
    zenith: 0x1d2550,
    horizon: 0x5a4a72,
    skyGround: 0x3a3050,
    fog: 0x443e5e,
    light: 0xb0b0ff,
    lightI: 0.3,
    hemiSky: 0x7a7aae,
    hemiGround: 0x30261e,
    hemiI: 1.05,
  },
  { h: 21, ...NIGHT },
  { h: 24, ...NIGHT },
];

const tmpA = new Color();
const tmpB = new Color();

function mixHex(out: Color, a: number, b: number, t: number): void {
  // Blend in linear space (Color.setHex converts from sRGB) for even transitions.
  out.copy(tmpA.setHex(a)).lerp(tmpB.setHex(b), t);
}

/** Smooth 0→1 between edges a and b. */
function smooth(a: number, b: number, x: number): number {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

export function createSkyLighting(): SkyLighting {
  return {
    zenith: new Color(),
    horizon: new Color(),
    skyGround: new Color(),
    fog: new Color(),
    light: new Color(),
    lightIntensity: 0,
    lightDir: new Vector3(0, 1, 0),
    sunDir: new Vector3(0, 1, 0),
    moonDir: new Vector3(0, -1, 0),
    hemiSky: new Color(),
    hemiGround: new Color(),
    hemiIntensity: 1,
    stars: 0,
    lamps: 0,
    sunVisible: 1,
    moonVisible: 0,
  };
}

/** Where a body on an east → south → west arc is, at `t` (0 = rising, 1 = setting). */
function arc(out: Vector3, t: number): Vector3 {
  const a = Math.PI * t;
  return out.set(Math.cos(a), Math.sin(a) * 0.95, Math.sin(a) * 0.75 + 0.12).normalize();
}

/** Fills `out` with the lighting at `minutes` past midnight. */
export function sampleSky(out: SkyLighting, minutes: number): SkyLighting {
  const h = (((minutes / 60) % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1]!.h <= h) i++;
  const a = KEYS[i]!;
  const b = KEYS[i + 1]!;
  const t = smooth(0, 1, (h - a.h) / (b.h - a.h || 1));
  mixHex(out.zenith, a.zenith, b.zenith, t);
  mixHex(out.horizon, a.horizon, b.horizon, t);
  mixHex(out.skyGround, a.skyGround, b.skyGround, t);
  mixHex(out.fog, a.fog, b.fog, t);
  mixHex(out.light, a.light, b.light, t);
  mixHex(out.hemiSky, a.hemiSky, b.hemiSky, t);
  mixHex(out.hemiGround, a.hemiGround, b.hemiGround, t);
  out.lightIntensity = a.lightI + (b.lightI - a.lightI) * t;
  out.hemiIntensity = a.hemiI + (b.hemiI - a.hemiI) * t;

  const dayLen = (NIGHTFALL - DAWN) / 60;
  const nightLen = 24 - dayLen;
  const sunT = (h - DAWN / 60) / dayLen;
  const moonT = (((h - NIGHTFALL / 60 + 24) % 24) / nightLen) * 0.9 + 0.05;
  arc(out.sunDir, sunT);
  arc(out.moonDir, moonT);
  const isDay = sunT >= 0 && sunT <= 1;
  if (!isDay) out.sunDir.y = -Math.abs(out.sunDir.y) - 0.1;
  if (isDay) out.moonDir.y = -0.3;
  out.sunVisible = isDay ? smooth(-0.02, 0.06, out.sunDir.y) : 0;
  out.moonVisible = isDay ? 0 : smooth(0, 0.12, out.moonDir.y);
  // The light follows the sun by day and the moon by night, never quite at the horizon (so
  // shadows stay a sensible length); the keyframes dim it around the switch at dusk and dawn.
  out.lightDir.copy(isDay ? out.sunDir : out.moonDir);
  out.lightDir.y = Math.max(out.lightDir.y, 0.32);
  out.lightDir.normalize();

  out.stars = h >= 12 ? smooth(19.3, 20.6, h) : 1 - smooth(4.6, 5.9, h);
  out.lamps = h >= 12 ? smooth(17.6, 19.4, h) : 1 - smooth(5.6, 7, h);
  return out;
}
