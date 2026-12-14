import { useEffect, useMemo, useState } from 'preact/hooks';
import { type BootProgress, type BootStep, runBootSteps } from '../core/boot';
import { type DeviceCapabilities, detectCapabilities } from '../platform/capabilities';
import { requestPersistentStorage } from '../platform/storage';
import { RotatePrompt } from '../ui/components/RotatePrompt';
import { GameScreen } from '../ui/screens/GameScreen';
import { LandingScreen, type LandingStatus } from '../ui/screens/LandingScreen';
import { buildInfo, formatBuildLabel } from './buildInfo';
import { loadSettings, saveSettings, type Settings } from './settings';

/**
 * Application shell: boots and checks the device, shows the title screen, then hosts the game.
 * The full app state machine (Title → Loading → Playing ⇄ Paused, saves) arrives in Phase 2.
 */
export function App() {
  const [status, setStatus] = useState<LandingStatus>({ kind: 'booting', progress: 0, label: '' });
  const [caps, setCaps] = useState<DeviceCapabilities | null>(null);
  const [playing, setPlaying] = useState(false);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const showDebug = useMemo(() => new URLSearchParams(location.search).has('debug'), []);

  useEffect(() => {
    let cancelled = false;
    let detected: DeviceCapabilities | null = null;

    const steps: BootStep[] = [
      {
        id: 'graphics',
        label: 'Checking graphics',
        run: () => {
          detected = detectCapabilities();
          if (!detected.webgl2.supported) {
            throw new Error('WebGL2 is not available in this browser.');
          }
        },
      },
      {
        id: 'storage',
        label: 'Preparing storage',
        optional: true,
        run: async () => {
          if (!('indexedDB' in window)) throw new Error('IndexedDB unavailable');
          await requestPersistentStorage();
        },
      },
    ];

    const onProgress = (p: BootProgress) => {
      if (!cancelled) setStatus({ kind: 'booting', progress: p.progress, label: p.label });
    };

    void runBootSteps(steps, onProgress).then((result) => {
      if (cancelled) return;
      setCaps(detected);
      if (result.ok) {
        for (const w of result.warnings) console.warn(`[boot] ${w.stepId} failed`, w.error);
        setStatus({ kind: 'ready' });
      } else {
        const message = result.error instanceof Error ? result.error.message : String(result.error);
        setStatus({ kind: 'error', message });
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const changeSettings = (s: Settings) => {
    setSettings(s);
    saveSettings(s);
  };

  return (
    <div class="app-root">
      {playing ? (
        <GameScreen
          capabilities={caps}
          settings={settings}
          onSettingsChange={changeSettings}
          onExit={() => setPlaying(false)}
        />
      ) : (
        <LandingScreen
          status={status}
          buildLabel={formatBuildLabel(buildInfo)}
          capabilities={caps}
          initiallyShowDeviceInfo={showDebug}
          onStart={() => setPlaying(true)}
        />
      )}
      <RotatePrompt />
    </div>
  );
}
