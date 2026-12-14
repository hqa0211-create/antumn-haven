// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { installTouchGuards } from '@/platform/iosGuards';

function touchMove(target: Element, fingers: number): Event {
  const e = new Event('touchmove', { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'touches', { value: { length: fingers } });
  target.dispatchEvent(e);
  return e;
}

describe('installTouchGuards', () => {
  let uninstall: (() => void) | undefined;
  afterEach(() => {
    uninstall?.();
    uninstall = undefined;
    document.body.innerHTML = '';
  });

  it('blocks page scroll and pinch gestures', () => {
    uninstall = installTouchGuards(document);
    const el = document.createElement('div');
    document.body.appendChild(el);

    expect(touchMove(el, 1).defaultPrevented).toBe(true);

    const gesture = new Event('gesturestart', { bubbles: true, cancelable: true });
    el.dispatchEvent(gesture);
    expect(gesture.defaultPrevented).toBe(true);
  });

  it('allows one-finger scrolling inside [data-allow-scroll] but never pinch', () => {
    uninstall = installTouchGuards(document);
    document.body.innerHTML = '<div data-allow-scroll><p id="inner">list</p></div>';
    const inner = document.getElementById('inner')!;

    expect(touchMove(inner, 1).defaultPrevented).toBe(false);
    expect(touchMove(inner, 2).defaultPrevented).toBe(true);
  });

  it('removes listeners on uninstall', () => {
    installTouchGuards(document)();
    const el = document.createElement('div');
    document.body.appendChild(el);
    expect(touchMove(el, 1).defaultPrevented).toBe(false);
  });
});
