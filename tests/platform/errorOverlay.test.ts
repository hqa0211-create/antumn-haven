// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { describeError, installErrorOverlay } from '@/platform/errorOverlay';

describe('describeError', () => {
  it('formats Error instances, strings and objects', () => {
    expect(describeError(new TypeError('boom')).message).toBe('TypeError: boom');
    expect(describeError('plain')).toEqual({ message: 'plain', detail: '' });
    expect(describeError({ code: 3 }).message).toBe('{"code":3}');
  });
});

describe('installErrorOverlay', () => {
  let uninstall: (() => void) | undefined;
  afterEach(() => {
    uninstall?.();
    uninstall = undefined;
  });

  it('shows uncaught errors on screen and can be dismissed', () => {
    uninstall = installErrorOverlay(window);
    window.dispatchEvent(new ErrorEvent('error', { error: new Error('shader failed') }));

    const overlay = document.getElementById('ah-error-overlay');
    expect(overlay).not.toBeNull();
    expect(overlay!.textContent).toContain('Error: shader failed');

    const dismiss = [...overlay!.querySelectorAll('button')].find(
      (b) => b.textContent === 'Dismiss',
    );
    dismiss!.click();
    expect(document.getElementById('ah-error-overlay')).toBeNull();
  });

  it('shows unhandled promise rejections', () => {
    uninstall = installErrorOverlay(window);
    const event = new Event('unhandledrejection') as PromiseRejectionEvent;
    Object.defineProperty(event, 'reason', { value: 'save failed' });
    window.dispatchEvent(event);
    expect(document.getElementById('ah-error-overlay')!.textContent).toContain('save failed');
  });
});
