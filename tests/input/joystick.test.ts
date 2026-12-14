import { describe, expect, it } from 'vitest';
import { joystickRadius, joystickVector } from '@/input/joystick';

describe('joystick', () => {
  it('has a dead zone', () => {
    expect(joystickVector(3, 0, 60).magnitude).toBe(0);
  });

  it('maps screen-up to forward and clamps at the rim', () => {
    const v = joystickVector(0, -200, 60);
    expect(v.magnitude).toBe(1);
    expect(v.y).toBeCloseTo(1);
    expect(v.x).toBeCloseTo(0);
  });

  it('sizes the stick for phones and tablets', () => {
    expect(joystickRadius(844, 390)).toBe(46);
    expect(joystickRadius(1194, 834)).toBe(84);
  });
});
