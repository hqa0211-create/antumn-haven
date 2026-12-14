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

    const horizontal = Math.cos(this.pitch) * this.distance;
    this.camera.position.set(
      this.focus.x + Math.sin(this.yaw) * horizontal,
      this.focus.y + Math.sin(this.pitch) * this.distance,
      this.focus.z + Math.cos(this.yaw) * horizontal,
    );
    this.look.set(this.focus.x, this.focus.y + 0.9, this.focus.z);
    this.camera.lookAt(this.look);
  }

  get focusPoint(): Vector3 {
    return this.focus;
  }
}
