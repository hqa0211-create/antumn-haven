export interface StickVector {
  /** -1..1, right positive. */
  x: number;
  /** -1..1, up (forward) positive. */
  y: number;
  /** 0..1 */
  magnitude: number;
}

/**
 * Converts a thumb offset from the joystick centre (CSS px, screen y down) into a stick vector
 * with a dead zone and a smooth response curve.
 */
export function joystickVector(
  dx: number,
  dy: number,
  radius: number,
  deadZone = 0.12,
): StickVector {
  const len = Math.hypot(dx, dy);
  if (radius <= 0 || len === 0) return { x: 0, y: 0, magnitude: 0 };
  const raw = Math.min(len / radius, 1);
  if (raw < deadZone) return { x: 0, y: 0, magnitude: 0 };
  const magnitude = (raw - deadZone) / (1 - deadZone);
  return { x: (dx / len) * magnitude, y: (-dy / len) * magnitude, magnitude };
}

/** Joystick size scales with the screen: comfortable on phones and on the iPad. */
export const joystickRadius = (viewportW: number, viewportH: number): number =>
  Math.round(Math.min(Math.max(Math.min(viewportW, viewportH) * 0.11, 46), 84));
