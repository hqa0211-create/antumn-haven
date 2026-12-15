import { joystickRadius, joystickVector, type StickVector } from './joystick';

/**
 * Touch-first input for the 3D world.
 *
 * Touch layout (landscape):
 *  - Left ~42 % of the screen: a floating joystick appears under the thumb (analog walk / run).
 *  - Anywhere else: one-finger drag rotates the camera, two-finger pinch zooms, a quick tap
 *    walks to that spot.
 * Mouse (development): drag = rotate, click = walk there, wheel = zoom.
 * Keyboard (development): WASD / arrows move (Shift = run), Q / E rotate the camera,
 * Space / F = action (chop, mine, pick up).
 *
 * Game code reads `stick` each step and drains look/zoom/tap events each frame.
 */

interface CameraPointer {
  x: number;
  y: number;
  startX: number;
  startY: number;
  startTime: number;
  dragged: boolean;
}

/**
 * Lets the game claim a touch that lands on something draggable (the building preview): the
 * finger then drags it instead of walking or turning the camera. Coordinates are in CSS pixels
 * relative to the game element.
 */
export interface DragHandler {
  begin(x: number, y: number): boolean;
  move(x: number, y: number): void;
  end(): void;
}

const TAP_MAX_MOVE = 10;
const TAP_MAX_MS = 320;
const JOYSTICK_ZONE = 0.42;

export class InputManager {
  readonly stick: StickVector = { x: 0, y: 0, magnitude: 0 };
  private joyId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };
  private joyRadius = 64;
  private readonly cameraPointers = new Map<number, CameraPointer>();
  private pinchDistance = 0;
  private lookX = 0;
  private lookY = 0;
  private zoomFactor = 1;
  private readonly taps: { x: number; y: number }[] = [];
  /** The joystick touch, to tell a quick tap from the start of a walk. */
  private joyTap = { x: 0, y: 0, time: 0, moved: false };
  private readonly keys = new Set<string>();
  private readonly pressed: string[] = [];
  /** Set by the game while something can be dragged. */
  dragHandler: DragHandler | null = null;
  private drag: { id: number; x: number; y: number; time: number; moved: boolean } | null = null;
  private readonly base: HTMLDivElement;
  private readonly knob: HTMLDivElement;
  private readonly hint: HTMLDivElement;
  /** Set once the player has moved; used to hide the onboarding hint. */
  hasMoved = false;

  constructor(private readonly el: HTMLElement) {
    el.style.touchAction = 'none';
    this.base = document.createElement('div');
    this.base.className = 'joystick';
    this.knob = document.createElement('div');
    this.knob.className = 'joystick__knob';
    this.base.appendChild(this.knob);
    this.hint = document.createElement('div');
    this.hint.className = 'joystick-hint';
    this.hint.setAttribute('aria-hidden', 'true');
    el.append(this.hint, this.base);

    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    el.addEventListener('lostpointercapture', this.onUp);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.layoutHint();
  }

  private layoutHint(): void {
    const r = joystickRadius(window.innerWidth, window.innerHeight);
    this.hint.style.width = this.hint.style.height = `${r * 2}px`;
  }

  /** Movement from the joystick or keyboard, in screen terms (x right, y forward). */
  readMove(): StickVector {
    if (this.joyId !== null) return this.stick;
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    const len = Math.hypot(x, y);
    if (len === 0) return { x: 0, y: 0, magnitude: 0 };
    const mag = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1 : 0.8;
    return { x: (x / len) * mag, y: (y / len) * mag, magnitude: mag };
  }

  consumeLook(): { dx: number; dy: number } {
    let dx = this.lookX;
    const dy = this.lookY;
    if (this.keys.has('KeyQ')) dx -= 6;
    if (this.keys.has('KeyE')) dx += 6;
    this.lookX = this.lookY = 0;
    return { dx, dy };
  }

  consumeZoom(): number {
    const z = this.zoomFactor;
    this.zoomFactor = 1;
    return z;
  }

  /** Keys pressed (not auto-repeated) since the last call, by `KeyboardEvent.code`. */
  consumeKeys(): readonly string[] {
    return this.pressed.splice(0, this.pressed.length);
  }

  consumeTaps(): readonly { x: number; y: number }[] {
    const t = this.taps.splice(0, this.taps.length);
    return t;
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const rect = this.el.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events in tests can't be captured */
    }

    if (this.drag === null && this.cameraPointers.size === 0 && this.dragHandler?.begin(lx, ly)) {
      this.drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        time: performance.now(),
        moved: false,
      };
      e.preventDefault();
      return;
    }

    if (e.pointerType !== 'mouse' && this.joyId === null && lx < rect.width * JOYSTICK_ZONE) {
      this.joyId = e.pointerId;
      this.joyTap = { x: e.clientX, y: e.clientY, time: performance.now(), moved: false };
      this.joyRadius = joystickRadius(rect.width, rect.height);
      // Keep the whole joystick on screen.
      this.joyOrigin.x = Math.max(lx, this.joyRadius + 8);
      this.joyOrigin.y = Math.min(
        Math.max(ly, this.joyRadius + 8),
        rect.height - this.joyRadius - 8,
      );
      const size = this.joyRadius * 2;
      Object.assign(this.base.style, {
        width: `${size}px`,
        height: `${size}px`,
        left: `${this.joyOrigin.x - this.joyRadius}px`,
        top: `${this.joyOrigin.y - this.joyRadius}px`,
      });
      this.base.classList.add('joystick--active');
      this.hint.classList.add('joystick-hint--hidden');
      this.updateStick(lx, ly);
      e.preventDefault();
      return;
    }

    this.cameraPointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      dragged: false,
    });
    if (this.cameraPointers.size === 2) this.pinchDistance = this.currentPinch();
    e.preventDefault();
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (this.drag && e.pointerId === this.drag.id) {
      const rect = this.el.getBoundingClientRect();
      if (Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y) > TAP_MAX_MOVE)
        this.drag.moved = true;
      if (this.drag.moved) this.dragHandler?.move(e.clientX - rect.left, e.clientY - rect.top);
      return;
    }
    if (e.pointerId === this.joyId) {
      const rect = this.el.getBoundingClientRect();
      if (Math.hypot(e.clientX - this.joyTap.x, e.clientY - this.joyTap.y) > TAP_MAX_MOVE)
        this.joyTap.moved = true;
      this.updateStick(e.clientX - rect.left, e.clientY - rect.top);
      return;
    }
    const p = this.cameraPointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (Math.hypot(p.x - p.startX, p.y - p.startY) > TAP_MAX_MOVE) p.dragged = true;

    if (this.cameraPointers.size >= 2) {
      const d = this.currentPinch();
      if (this.pinchDistance > 0 && d > 0) this.zoomFactor *= this.pinchDistance / d;
      this.pinchDistance = d;
      // Two-finger drag also rotates (half speed, shared between both fingers).
      this.lookX += dx * 0.5;
    } else if (p.dragged) {
      this.lookX += dx;
      this.lookY += dy;
    }
  };

  private readonly onUp = (e: Event): void => {
    const pe = e as PointerEvent;
    if (this.drag && pe.pointerId === this.drag.id) {
      const d = this.drag;
      this.drag = null;
      this.dragHandler?.end();
      // A quick touch on the draggable thing is still a tap.
      if (e.type === 'pointerup' && !d.moved && performance.now() - d.time < TAP_MAX_MS) {
        const rect = this.el.getBoundingClientRect();
        this.taps.push({ x: pe.clientX - rect.left, y: pe.clientY - rect.top });
      }
      return;
    }
    if (pe.pointerId === this.joyId) {
      this.joyId = null;
      this.stick.x = this.stick.y = this.stick.magnitude = 0;
      this.base.classList.remove('joystick--active');
      this.knob.style.transform = '';
      // A quick touch that never moved is a tap (walk there, cast at the water…), not a walk.
      if (
        e.type === 'pointerup' &&
        !this.joyTap.moved &&
        performance.now() - this.joyTap.time < TAP_MAX_MS
      ) {
        const rect = this.el.getBoundingClientRect();
        this.taps.push({ x: pe.clientX - rect.left, y: pe.clientY - rect.top });
      }
      return;
    }
    const p = this.cameraPointers.get(pe.pointerId);
    if (!p) return;
    const wasMulti = this.cameraPointers.size > 1;
    this.cameraPointers.delete(pe.pointerId);
    if (this.cameraPointers.size < 2) this.pinchDistance = 0;
    if (
      e.type === 'pointerup' &&
      !wasMulti &&
      !p.dragged &&
      performance.now() - p.startTime < TAP_MAX_MS
    ) {
      const rect = this.el.getBoundingClientRect();
      this.taps.push({ x: pe.clientX - rect.left, y: pe.clientY - rect.top });
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.zoomFactor *= Math.exp(e.deltaY * 0.0012);
  };

  /** Action key (Space / F) held down. */
  get actionKeyHeld(): boolean {
    return this.keys.has('Space') || this.keys.has('KeyF');
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.code === 'Space') e.preventDefault();
    if (!e.repeat) this.pressed.push(e.code);
    this.keys.add(e.code);
    if (/^(Key[WASD]|Arrow)/.test(e.code)) this.hasMoved = true;
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.pressed.length = 0;
  };

  private updateStick(lx: number, ly: number): void {
    const dx = lx - this.joyOrigin.x;
    const dy = ly - this.joyOrigin.y;
    const v = joystickVector(dx, dy, this.joyRadius);
    this.stick.x = v.x;
    this.stick.y = v.y;
    this.stick.magnitude = v.magnitude;
    if (v.magnitude > 0) this.hasMoved = true;
    const len = Math.hypot(dx, dy);
    const k = len > this.joyRadius ? this.joyRadius / len : 1;
    this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  }

  private currentPinch(): number {
    const pts = [...this.cameraPointers.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
  }

  dispose(): void {
    const el = this.el;
    el.removeEventListener('pointerdown', this.onDown);
    el.removeEventListener('pointermove', this.onMove);
    el.removeEventListener('pointerup', this.onUp);
    el.removeEventListener('pointercancel', this.onUp);
    el.removeEventListener('lostpointercapture', this.onUp);
    el.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.base.remove();
    this.hint.remove();
  }
}
