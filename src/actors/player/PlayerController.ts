import { clamp, damp, dampAngle, type Vec2, wrapAngle } from '../../core/math';

/** What the controller needs from the world (implemented by CollisionWorld). */
export interface MovementWorld {
  resolve(px: number, pz: number, nx: number, nz: number, radius: number, out: Vec2): void;
  groundHeight(x: number, z: number): number;
}

export interface MoveInput {
  /** Desired direction in world space (x, z); length 0..1 (analog joystick). */
  x: number;
  z: number;
}

export const PLAYER_RADIUS = 0.35;
export const WALK_SPEED = 3.0;
export const RUN_SPEED = 5.2;

/**
 * Kinematic player movement: analog speed (light push walks, full push runs), smooth
 * acceleration, collision sliding, terrain following, and tap-to-move.
 * Runs at a fixed timestep; the view interpolates between `prev` and current positions.
 */
export class PlayerController {
  x: number;
  z: number;
  y: number;
  prevX: number;
  prevZ: number;
  prevY: number;
  yaw = 0;
  prevYaw = 0;
  speed = 0;
  turnRate = 0;
  private vx = 0;
  private vz = 0;
  private target: Vec2 | null = null;
  private face: Vec2 | null = null;
  private stuckTimer = 0;
  private readonly out: Vec2 = { x: 0, z: 0 };

  constructor(
    private readonly world: MovementWorld,
    x: number,
    z: number,
    yaw = 0,
  ) {
    this.x = this.prevX = x;
    this.z = this.prevZ = z;
    this.y = this.prevY = world.groundHeight(x, z);
    this.yaw = this.prevYaw = yaw;
  }

  /** Walk toward a point (tap-to-move). Cleared by joystick input, arrival or getting stuck. */
  moveTo(x: number, z: number): void {
    this.target = { x, z };
    this.stuckTimer = 0;
  }

  get moveTarget(): Readonly<Vec2> | null {
    return this.target;
  }

  cancelMoveTo(): void {
    this.target = null;
  }

  /** Turn to look at a point while standing still (e.g. while chopping). */
  faceToward(x: number, z: number): void {
    this.face = { x, z };
  }

  step(dt: number, input: MoveInput): void {
    this.prevX = this.x;
    this.prevZ = this.z;
    this.prevY = this.y;
    this.prevYaw = this.yaw;

    let ix = input.x;
    let iz = input.z;
    let mag = Math.hypot(ix, iz);
    if (mag > 0.05) {
      this.target = null;
    } else if (this.target) {
      const dx = this.target.x - this.x;
      const dz = this.target.z - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.25) {
        this.target = null;
        ix = iz = mag = 0;
      } else {
        // Ease in on arrival.
        const m = clamp(dist / 1.2, 0.35, 0.9);
        ix = (dx / dist) * m;
        iz = (dz / dist) * m;
        mag = m;
      }
    }
    if (mag > 1) {
      ix /= mag;
      iz /= mag;
      mag = 1;
    }

    // Analog speed: up to 85 % stick = walk range, full stick = run.
    const targetSpeed = mag < 0.05 ? 0 : mag < 0.85 ? (mag / 0.85) * WALK_SPEED : RUN_SPEED;
    const dirX = mag > 0 ? ix / mag : 0;
    const dirZ = mag > 0 ? iz / mag : 0;
    const accel = targetSpeed > this.speed ? 10 : 14;
    this.vx = damp(this.vx, dirX * targetSpeed, accel, dt);
    this.vz = damp(this.vz, dirZ * targetSpeed, accel, dt);

    const nx = this.x + this.vx * dt;
    const nz = this.z + this.vz * dt;
    this.world.resolve(this.x, this.z, nx, nz, PLAYER_RADIUS, this.out);
    const moved = Math.hypot(this.out.x - this.x, this.out.z - this.z);
    // Actual speed (after collisions) drives the animation.
    this.speed = moved / dt;
    this.x = this.out.x;
    this.z = this.out.z;

    if (this.target) {
      this.stuckTimer = moved < targetSpeed * dt * 0.25 ? this.stuckTimer + dt : 0;
      if (this.stuckTimer > 0.4) this.target = null;
    }

    // Face the movement direction.
    if (mag > 0.05) {
      const desired = Math.atan2(dirX, dirZ);
      const before = this.yaw;
      this.yaw = wrapAngle(dampAngle(this.yaw, desired, 12, dt));
      this.turnRate = wrapAngle(this.yaw - before) / dt;
    } else if (this.face) {
      const desired = Math.atan2(this.face.x - this.x, this.face.z - this.z);
      const before = this.yaw;
      this.yaw = wrapAngle(dampAngle(this.yaw, desired, 16, dt));
      this.turnRate = wrapAngle(this.yaw - before) / dt;
      if (Math.abs(wrapAngle(desired - this.yaw)) < 0.02) this.face = null;
    } else {
      this.turnRate = damp(this.turnRate, 0, 8, dt);
    }
    if (mag > 0.05) this.face = null;

    // Follow the ground smoothly (small steps onto decks, slopes).
    const g = this.world.groundHeight(this.x, this.z);
    this.y = Math.abs(g - this.y) > 1 ? g : damp(this.y, g, 18, dt);
  }
}
