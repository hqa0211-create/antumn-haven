import { type PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp, dampAngle } from '../core/math';

/**
 * Elevated three-quarter "isometric" camera that orbits and follows the player.
 * - yaw: rotation around the player (drag horizontally)
 * - pitch: elevation angle (drag vertically, limited range)
 * - distance: zoom (pinch / mouse wheel)
 * Everything is smoothed for a calm, cozy feel.
 */
export const CAMERA_LIMITS = {
  minPitch: 0.62,
  maxPitch: 1.12,
  minDistance: 9,
  maxDistance: 30,
} as const;

export class CameraRig {
  yaw = 0.35;
  pitch = 0.88;
  distance = 22;
  private yawTarget = this.yaw;
  private pitchTarget = this.pitch;
  private distanceTarget = this.distance;
  private readonly focus = new Vector3();
  private readonly look = new Vector3();
  private initialised = false;
  /** Screen-shake energy (0..1), decays quickly. */
  private trauma = 0;
  private shakeTime = 0;
  /** 0–1: eases the camera in for a close moment (a fish on the line), without losing the zoom. */
  private closeUp = 0;
  private closeUpTarget = 0;
  /** 0–1: tilts the camera to look more steeply down (placing a building). */
  private overhead = 0;
  private overheadTarget = 0;

  constructor(readonly camera: PerspectiveCamera) {}

  /** Drag in CSS pixels. */
  rotate(dxPixels: number, dyPixels: number): void {
    this.yawTarget -= dxPixels * 0.0065;
    this.pitchTarget = clamp(
      this.pitchTarget + dyPixels * 0.0035,
      CAMERA_LIMITS.minPitch,
      CAMERA_LIMITS.maxPitch,
    );
  }

  /** factor < 1 zooms in. */
  zoom(factor: number): void {
    this.distanceTarget = clamp(
      this.distanceTarget * factor,
      CAMERA_LIMITS.minDistance,
      CAMERA_LIMITS.maxDistance,
    );
  }

  /** Unit vectors on the ground plane for camera-relative movement. */
  groundAxes(): { fx: number; fz: number; rx: number; rz: number } {
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    return { fx: -s, fz: -c, rx: c, rz: -s };
  }

  update(dt: number, target: Vector3): void {
    if (!this.initialised) {
      this.focus.copy(target);
      this.initialised = true;
    } else {
      this.focus.set(
        damp(this.focus.x, target.x, 7, dt),
        damp(this.focus.y, target.y, 5, dt),
        damp(this.focus.z, target.z, 7, dt),
      );
    }
    this.yaw = dampAngle(this.yaw, this.yawTarget, 10, dt);
    this.pitch = damp(this.pitch, this.pitchTarget, 10, dt);
    this.distance = damp(this.distance, this.distanceTarget, 8, dt);
    this.closeUp = damp(this.closeUp, this.closeUpTarget, 2.5, dt);
    this.overhead = damp(this.overhead, this.overheadTarget, 3, dt);
    // Close-ups pull in to at most ~11 m (never farther out than the player's own zoom).
    const dist = this.distance - Math.max(0, this.distance - 11) * this.closeUp;

    const pitch = this.pitch + Math.max(0, 1.12 - this.pitch) * this.overhead;
    const horizontal = Math.cos(pitch) * dist;
    this.camera.position.set(
      this.focus.x + Math.sin(this.yaw) * horizontal,
      this.focus.y + Math.sin(pitch) * dist,
      this.focus.z + Math.cos(this.yaw) * horizontal,
    );
    this.look.set(this.focus.x, this.focus.y + 0.9, this.focus.z);
    if (this.trauma > 0) {
      // Smooth pseudo-random shake (squared falloff feels punchy but short).
      this.shakeTime += dt;
      const a = this.trauma * this.trauma * 0.16;
      const t = this.shakeTime * 32;
      this.camera.position.x += Math.sin(t * 1.1) * a;
      this.camera.position.y += Math.sin(t * 1.7 + 1.3) * a;
      this.camera.position.z += Math.sin(t * 0.9 + 2.1) * a;
      this.trauma = Math.max(0, this.trauma - dt * 2.2);
    }
    this.camera.lookAt(this.look);
  }

  /** Eases the camera in (true) or back out (false). */
  setCloseUp(on: boolean): void {
    this.closeUpTarget = on ? 1 : 0;
  }

  /** Tilts the camera to look down more steeply (true) or back to the player's angle. */
  setOverhead(on: boolean): void {
    this.overheadTarget = on ? 1 : 0;
  }

  /** Adds a short camera shake (0..1), e.g. when a tree hits the ground. */
  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  get focusPoint(): Vector3 {
    return this.focus;
  }
}
