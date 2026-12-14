import { buildInfo } from '../../app/buildInfo';
import type { DeviceCapabilities } from '../../platform/capabilities';

/**
 * On-device diagnostics (no Safari Web Inspector without a Mac). Opened by tapping the build
 * label, or by adding `?debug` to the URL.
 */
export function DeviceInfoPanel({
  capabilities: c,
  onClose,
}: {
  readonly capabilities: DeviceCapabilities | null;
  readonly onClose: () => void;
}) {
  const rows: Array<[string, string]> = [
    ['Version', `${buildInfo.version} (${buildInfo.commit})`],
    ['Environment', buildInfo.env],
    ['Built', buildInfo.builtAt],
  ];
  if (c) {
    rows.push(
      ['WebGL2', c.webgl2.supported ? 'yes' : 'no'],
      ['GPU', c.webgl2.renderer ?? '—'],
      ['Max texture', c.webgl2.maxTextureSize ? `${c.webgl2.maxTextureSize}px` : '—'],
      ['iPad', yesNo(c.isIPad)],
      ['Touch', yesNo(c.isTouch)],
      ['Installed (PWA)', yesNo(c.isStandalone)],
      ['Screen', `${c.screenWidth}×${c.screenHeight} @${c.devicePixelRatio}x`],
      ['CPU threads', c.hardwareConcurrency?.toString() ?? '—'],
      ['IndexedDB', yesNo(c.indexedDB)],
      ['Service worker', yesNo(c.serviceWorker)],
      ['User agent', c.userAgent],
    );
  }

  return (
    <aside class="device-info" aria-label="Device info" data-allow-scroll>
      <header>
        <strong>Device info</strong>
        <button type="button" class="btn btn--small" onClick={onClose}>
          Close
        </button>
      </header>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

const yesNo = (v: boolean) => (v ? 'yes' : 'no');
