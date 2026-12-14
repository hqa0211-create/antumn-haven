import { describe, expect, it } from 'vitest';
import { formatBuildLabel } from '@/app/buildInfo';

const base = { version: '0.1.0', commit: 'abc1234', builtAt: '2026-12-14T00:00:00Z' };

describe('formatBuildLabel', () => {
  it('hides the environment for production', () => {
    expect(formatBuildLabel({ ...base, env: 'production' })).toBe('v0.1.0 · abc1234');
  });

  it('shows the environment for previews and local builds', () => {
    expect(formatBuildLabel({ ...base, env: 'preview' })).toBe('v0.1.0 · abc1234 · preview');
    expect(formatBuildLabel({ ...base, env: 'local' })).toBe('v0.1.0 · abc1234 · local');
  });
});
