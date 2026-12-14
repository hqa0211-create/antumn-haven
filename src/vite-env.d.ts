/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** Injected by vite.config.ts `define`. */
declare const __APP_VERSION__: string;
declare const __BUILD_COMMIT__: string;
declare const __BUILD_TIME__: string;
declare const __BUILD_ENV__: string;

/** Non-standard iOS Safari flag: true when launched from the home screen. */
interface Navigator {
  readonly standalone?: boolean;
}
