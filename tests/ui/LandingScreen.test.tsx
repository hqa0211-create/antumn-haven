// @vitest-environment jsdom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateLeaves } from '@/ui/components/FallingLeaves';
import { LandingScreen, type LandingScreenProps } from '@/ui/screens/LandingScreen';

function mount(overrides: Partial<LandingScreenProps> = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const props: LandingScreenProps = {
    status: { kind: 'ready' },
    entered: false,
    buildLabel: 'v0.1.0 · test',
    capabilities: null,
    onStart: vi.fn(),
    onBack: vi.fn(),
    ...overrides,
  };
  void act(() => render(<LandingScreen {...props} />, container));
  return { container, props };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('LandingScreen', () => {
  it('shows the game title', () => {
    const { container } = mount();
    expect(container.querySelector('h1')?.textContent).toBe('AUTUMN HAVEN');
  });

  it('shows boot progress while booting', () => {
    const { container } = mount({
      status: { kind: 'booting', progress: 0.5, label: 'Checking graphics' },
    });
    const bar = container.querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('50');
    expect(container.textContent).toContain('Checking graphics');
  });

  it('calls onStart when the start button is tapped', () => {
    const { container, props } = mount();
    const start = container.querySelector<HTMLButtonElement>('.btn--primary')!;
    expect(start.textContent).toBe('Tap to begin');
    void act(() => start.click());
    expect(props.onStart).toHaveBeenCalledOnce();
  });

  it('shows an error message when boot fails', () => {
    const { container } = mount({ status: { kind: 'error', message: 'WebGL2 missing' } });
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('WebGL2 missing');
    expect(container.querySelector('.btn--primary')).toBeNull();
  });

  it('toggles the device info panel from the build badge', () => {
    const { container } = mount();
    expect(container.querySelector('.device-info')).toBeNull();
    void act(() => container.querySelector<HTMLButtonElement>('.build-badge')!.click());
    expect(container.querySelector('.device-info')).not.toBeNull();
  });
});

describe('generateLeaves', () => {
  it('is deterministic and respects the count', () => {
    expect(generateLeaves(10, 1)).toEqual(generateLeaves(10, 1));
    expect(generateLeaves(10, 1)).toHaveLength(10);
  });
});
