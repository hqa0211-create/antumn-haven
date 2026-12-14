import { describe, expect, it, vi } from 'vitest';
import { type BootProgress, runBootSteps } from '@/core/boot';

describe('runBootSteps', () => {
  it('runs steps in order and reports weighted progress', async () => {
    const order: string[] = [];
    const progress: BootProgress[] = [];
    const result = await runBootSteps(
      [
        { id: 'a', label: 'A', weight: 1, run: () => void order.push('a') },
        { id: 'b', label: 'B', weight: 3, run: () => Promise.resolve(void order.push('b')) },
      ],
      (p) => progress.push(p),
    );

    expect(result).toEqual({ ok: true, warnings: [] });
    expect(order).toEqual(['a', 'b']);
    expect(progress.map((p) => [p.stepId, p.progress])).toEqual([
      ['a', 0],
      ['b', 0.25],
      ['done', 1],
    ]);
  });

  it('stops at the first failing required step', async () => {
    const after = vi.fn();
    const error = new Error('no webgl');
    const result = await runBootSteps([
      {
        id: 'gfx',
        label: 'Graphics',
        run: () => {
          throw error;
        },
      },
      { id: 'later', label: 'Later', run: after },
    ]);

    expect(result).toEqual({ ok: false, failedStep: 'gfx', error });
    expect(after).not.toHaveBeenCalled();
  });

  it('records optional step failures as warnings and continues', async () => {
    const after = vi.fn();
    const result = await runBootSteps([
      {
        id: 'storage',
        label: 'Storage',
        optional: true,
        run: () => Promise.reject(new Error('x')),
      },
      { id: 'later', label: 'Later', run: after },
    ]);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.warnings.map((w) => w.stepId)).toEqual(['storage']);
    expect(after).toHaveBeenCalledOnce();
  });

  it('handles an empty step list', async () => {
    const progress: BootProgress[] = [];
    const result = await runBootSteps([], (p) => progress.push(p));
    expect(result.ok).toBe(true);
    expect(progress).toEqual([{ stepId: 'done', label: 'Ready', progress: 1 }]);
  });
});
