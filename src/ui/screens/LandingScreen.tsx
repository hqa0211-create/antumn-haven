import { useState } from 'preact/hooks';
import { GAME_TAGLINE, GAME_TITLE } from '../../app/config';
import type { DeviceCapabilities } from '../../platform/capabilities';
import { AutumnBackdrop } from '../components/AutumnBackdrop';
import { DeviceInfoPanel } from '../components/DeviceInfoPanel';
import { FallingLeaves } from '../components/FallingLeaves';
import { ProgressBar } from '../components/ProgressBar';
import '../styles/landing.css';

export type LandingStatus =
  | { readonly kind: 'booting'; readonly progress: number; readonly label: string }
  | { readonly kind: 'ready' }
  | { readonly kind: 'error'; readonly message: string };

export interface LandingScreenProps {
  readonly status: LandingStatus;
  readonly entered: boolean;
  readonly buildLabel: string;
  readonly capabilities: DeviceCapabilities | null;
  readonly initiallyShowDeviceInfo?: boolean;
  readonly onStart: () => void;
  readonly onBack: () => void;
}

export function LandingScreen(props: LandingScreenProps) {
  const { status, entered, buildLabel, capabilities, onStart, onBack } = props;
  const [showInfo, setShowInfo] = useState(props.initiallyShowDeviceInfo ?? false);

  return (
    <main class="landing" aria-label={GAME_TITLE}>
      <AutumnBackdrop />
      <FallingLeaves count={14} seed={2026} />

      <section class="landing__center safe-area">
        <h1 class="landing__title">{GAME_TITLE}</h1>
        <p class="landing__tagline">{GAME_TAGLINE}</p>

        <div class="landing__action">
          {status.kind === 'booting' && (
            <ProgressBar progress={status.progress} label={status.label || 'Loading'} />
          )}

          {status.kind === 'ready' && !entered && (
            <button type="button" class="btn btn--primary" onClick={onStart}>
              Tap to begin
            </button>
          )}

          {status.kind === 'ready' && entered && (
            <div class="landing__notice" role="status">
              <p>The valley is still being prepared.</p>
              <p class="landing__notice-sub">The 3D world arrives in the next update.</p>
              <button type="button" class="btn btn--ghost" onClick={onBack}>
                Back
              </button>
            </div>
          )}

          {status.kind === 'error' && (
            <div class="landing__notice landing__notice--error" role="alert">
              <p>This device can't run AUTUMN HAVEN yet.</p>
              <p class="landing__notice-sub">{status.message}</p>
            </div>
          )}
        </div>
      </section>

      <button
        type="button"
        class="build-badge"
        aria-expanded={showInfo}
        onClick={() => setShowInfo((v) => !v)}
      >
        {buildLabel}
      </button>

      {showInfo && (
        <DeviceInfoPanel capabilities={capabilities} onClose={() => setShowInfo(false)} />
      )}
    </main>
  );
}
