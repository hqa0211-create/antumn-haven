/**
 * Device / browser capability detection. The results drive the default graphics quality preset
 * (Phase 1) and are shown in the on-screen device info panel, since there is no Safari Web
 * Inspector available when testing on the iPad alone.
 */
export interface WebGL2Probe {
  readonly supported: boolean;
  readonly maxTextureSize: number | null;
  readonly renderer: string | null;
}

export interface DeviceCapabilities {
  readonly webgl2: WebGL2Probe;
  readonly isIPad: boolean;
  readonly isTouch: boolean;
  /** Launched from the home screen as an installed PWA. */
  readonly isStandalone: boolean;
  readonly devicePixelRatio: number;
  readonly screenWidth: number;
  readonly screenHeight: number;
  readonly hardwareConcurrency: number | null;
  readonly indexedDB: boolean;
  readonly serviceWorker: boolean;
  readonly userAgent: string;
}

/**
 * iPadOS 13+ Safari reports a desktop Mac user agent by default, so a Mac UA with multi-touch
 * is treated as an iPad.
 */
export function detectIPad(userAgent: string, maxTouchPoints: number): boolean {
  if (/\biPad\b/.test(userAgent)) return true;
  return /\bMacintosh\b/.test(userAgent) && maxTouchPoints > 1;
}

/**
 * Creates a throwaway WebGL2 context to read limits, then releases it immediately so it does
 * not hold GPU memory (iOS limits the number of live contexts per page).
 */
export function probeWebGL2(doc: Document): WebGL2Probe {
  let gl: WebGL2RenderingContext | null;
  try {
    const canvas = doc.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    gl = canvas.getContext('webgl2');
  } catch {
    gl = null;
  }
  if (!gl) return { supported: false, maxTextureSize: null, renderer: null };

  const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  const renderer = gl.getParameter(gl.RENDERER) as string;
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return { supported: true, maxTextureSize, renderer };
}

export function isStandaloneDisplay(win: Window): boolean {
  if (win.navigator.standalone === true) return true;
  return (
    typeof win.matchMedia === 'function' && win.matchMedia('(display-mode: standalone)').matches
  );
}

export function detectCapabilities(win: Window = window): DeviceCapabilities {
  const nav = win.navigator;
  return {
    webgl2: probeWebGL2(win.document),
    isIPad: detectIPad(nav.userAgent, nav.maxTouchPoints ?? 0),
    isTouch: (nav.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in win,
    isStandalone: isStandaloneDisplay(win),
    devicePixelRatio: win.devicePixelRatio || 1,
    screenWidth: win.screen?.width ?? 0,
    screenHeight: win.screen?.height ?? 0,
    hardwareConcurrency: nav.hardwareConcurrency || null,
    indexedDB: 'indexedDB' in win && win.indexedDB != null,
    serviceWorker: 'serviceWorker' in nav,
    userAgent: nav.userAgent,
  };
}
