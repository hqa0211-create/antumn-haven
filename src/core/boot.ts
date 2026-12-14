/**
 * Runs an ordered list of boot steps and reports progress. Used by the loading screen now and
 * by asset/world loading later. Pure logic (no DOM), so it is unit-tested.
 */
export interface BootStep {
  readonly id: string;
  /** Human-readable label for the loading screen. */
  readonly label: string;
  /** Relative share of the progress bar. Defaults to 1. */
  readonly weight?: number;
  /** Optional steps log a warning on failure instead of aborting boot. */
  readonly optional?: boolean;
  readonly run: () => void | Promise<void>;
}

export interface BootProgress {
  readonly stepId: string;
  readonly label: string;
  /** 0..1 overall progress. */
  readonly progress: number;
}

export type BootResult =
  | { readonly ok: true; readonly warnings: readonly BootWarning[] }
  | { readonly ok: false; readonly failedStep: string; readonly error: unknown };

export interface BootWarning {
  readonly stepId: string;
  readonly error: unknown;
}

export async function runBootSteps(
  steps: readonly BootStep[],
  onProgress: (p: BootProgress) => void = () => {},
): Promise<BootResult> {
  const total = steps.reduce((sum, s) => sum + stepWeight(s), 0);
  const warnings: BootWarning[] = [];
  let done = 0;

  for (const step of steps) {
    onProgress({ stepId: step.id, label: step.label, progress: total > 0 ? done / total : 0 });
    try {
      await step.run();
    } catch (error) {
      if (!step.optional) return { ok: false, failedStep: step.id, error };
      warnings.push({ stepId: step.id, error });
    }
    done += stepWeight(step);
  }

  onProgress({ stepId: 'done', label: 'Ready', progress: 1 });
  return { ok: true, warnings };
}

function stepWeight(step: BootStep): number {
  const w = step.weight ?? 1;
  return Number.isFinite(w) && w > 0 ? w : 0;
}
