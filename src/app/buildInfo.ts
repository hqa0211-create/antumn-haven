export interface BuildInfo {
  readonly version: string;
  readonly commit: string;
  readonly builtAt: string;
  /** `production`, `preview` (Vercel preview deploy), `development` or `local`. */
  readonly env: string;
}

export const buildInfo: BuildInfo = {
  version: __APP_VERSION__,
  commit: __BUILD_COMMIT__,
  builtAt: __BUILD_TIME__,
  env: __BUILD_ENV__,
};

/**
 * Short label shown on screen so it is obvious which deployment the iPad is running,
 * e.g. `v0.1.0 · a1b2c3d · preview`.
 */
export function formatBuildLabel(info: BuildInfo): string {
  const parts = [`v${info.version}`, info.commit];
  if (info.env !== 'production') parts.push(info.env);
  return parts.join(' · ');
}
