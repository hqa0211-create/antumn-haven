export interface ProgressBarProps {
  /** 0..1 */
  readonly progress: number;
  readonly label: string;
}

export function ProgressBar({ progress, label }: ProgressBarProps) {
  const pct = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  return (
    <div
      class="progress"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
    >
      <div class="progress__track">
        <div class="progress__fill" style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
      <span class="progress__label">{label}…</span>
    </div>
  );
}
