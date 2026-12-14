import { useEffect, useRef, useState } from 'preact/hooks';
import type { Settings } from '../../app/settings';
import type { Game } from '../../game/Game';
import type { DeviceCapabilities } from '../../platform/capabilities';
import { ProgressBar } from '../components/ProgressBar';
import { Hud } from '../hud/Hud';
import '../styles/game.css';

export interface GameScreenProps {
  readonly capabilities: DeviceCapabilities | null;
  readonly settings: Settings;
  readonly onSettingsChange: (s: Settings) => void;
  readonly onExit: () => void;
}

type Phase =
  | { kind: 'loading'; progress: number; label: string }
  | { kind: 'ready' }
  | { kind: 'error'; message: string }
  | { kind: 'context-lost' };

/** Hosts the 3D game canvas, the loading overlay and the HUD. */
export function GameScreen({ capabilities, settings, onSettingsChange, onExit }: GameScreenProps) {
  const surface = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'loading', progress: 0, label: 'Loading' });

  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    let cancelled = false;
    let instance: Game | null = null;

    void (async () => {
      try {
        // Three.js and the world are split into their own chunk, loaded only when playing.
        const { Game } = await import('../../game/Game');
        instance = await Game.create({
          container: el,
          quality: settings.quality,
          sound: settings.sound,
          music: settings.music,
          soundVolume: settings.soundVolume,
          musicVolume: settings.musicVolume,
          device: {
            isIPad: capabilities?.isIPad ?? false,
            isTouch: capabilities?.isTouch ?? false,
            hardwareConcurrency: capabilities?.hardwareConcurrency ?? null,
          },
          onProgress: (progress, label) => {
            if (!cancelled) setPhase({ kind: 'loading', progress, label });
          },
          onContextLost: () => setPhase({ kind: 'context-lost' }),
          onContextRestored: () => setPhase({ kind: 'ready' }),
        });
        if (cancelled) {
          instance.dispose();
          return;
        }
        if (new URLSearchParams(location.search).has('debug')) {
          (window as unknown as { __autumnHaven?: Game }).__autumnHaven = instance;
        }
        setGame(instance);
        setPhase({ kind: 'ready' });
      } catch (error) {
        if (!cancelled)
          setPhase({
            kind: 'error',
            message: error instanceof Error ? error.message : String(error),
          });
      }
    })();

    return () => {
      cancelled = true;
      instance?.dispose();
    };
    // The game is created once; quality changes are applied live below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    game?.setQuality(settings.quality);
  }, [game, settings.quality]);

  useEffect(() => {
    game?.setSound(settings.sound);
  }, [game, settings.sound]);

  useEffect(() => {
    game?.setMusic(settings.music);
  }, [game, settings.music]);

  useEffect(() => {
    game?.setVolumes(settings.soundVolume, settings.musicVolume);
  }, [game, settings.soundVolume, settings.musicVolume]);

  const newGame = async () => {
    if (!game) return;
    await game.resetProgress();
    location.reload();
  };

  return (
    <div class="game-screen">
      <div class="game-surface" ref={surface} />
      {game && phase.kind === 'ready' && (
        <Hud
          game={game}
          settings={settings}
          onSettingsChange={onSettingsChange}
          onExit={onExit}
          onNewGame={() => void newGame()}
        />
      )}
      {phase.kind === 'loading' && (
        <div class="game-overlay game-overlay--loading">
          <h2 class="game-overlay__title">AUTUMN HAVEN</h2>
          <ProgressBar progress={phase.progress} label={phase.label} />
        </div>
      )}
      {phase.kind === 'error' && (
        <div class="game-overlay" role="alert">
          <p>The valley could not be loaded.</p>
          <p class="game-overlay__sub">{phase.message}</p>
          <button type="button" class="btn btn--ghost" onClick={onExit}>
            Back
          </button>
        </div>
      )}
      {phase.kind === 'context-lost' && (
        <div class="game-overlay" role="alert">
          <p>The graphics were paused by the system.</p>
          <button type="button" class="btn btn--primary" onClick={() => location.reload()}>
            Tap to continue
          </button>
        </div>
      )}
    </div>
  );
}
